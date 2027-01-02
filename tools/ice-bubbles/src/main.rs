// Air bubbles in the freezing water of the tray. The ice pushes the dissolved air out, it piles up in front of the ice,
// bubbles appear, feed on it by diffusion and are frozen in. The method and its limits: docs/ice-bubbles.md
//   node tools/ice-bubbles/export.js -18 tray.bin
//   cargo run --release -- tray tray.bin [bubbles.bin]     prints the numbers for ice/bubbles.js
//   cargo run --release -- flat 40                         flat ice at 40 um/s, to compare with experiments
// AIR=0.65 changes the air in the water (share of the saturation at 0 C).
use glam::Vec3;
use std::io::Write;
const D: f32 = 1.1e-3; // mm2/s, air in water at 0 C
const S: f32 = 0.029; // volume of air (1 atm) that water at 0 C holds
const K: f32 = 0.01; // share the ice keeps (Carte)
const CRIT: f32 = 30.; // saturation ratio at which bubbles appear (Carte)
const WIDTH: f32 = 1.5;
const J0: f32 = 1.; // 1/(mm2 s) at CRIT, rising e-fold per WIDTH: chosen, stands for the dust in the water
const RMIN: f32 = 0.004;
// vc: above this speed (5 to 25 um/s, Bari and Hallett) the ice closes over the bubble once it is past its widest point.
// slope: how fast it closes. The end is round, r^3 falls evenly with the distance (Thievenaz and others 2025).
// Rule taken from the experiments, diffusion alone gives threads.
struct B {
    vc: f32,
    slope: f32,
    top: f32,
    shut: bool,
    p: Vec3,
    u: Vec3,
    s: f32,
    r: f32,
    k: Vec<(f32, f32)>,
}
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let flat = a[1] == "flat";
    #[allow(non_snake_case)]
    let C0: f32 = std::env::var("AIR").map_or(0.45, |x| x.parse().unwrap());
    let h = if flat { 0.05 } else { 0.075f32 };
    let (l, f_, r_) = (15f32, 18f32, 4f32);
    let wall = |p: Vec3| {
        let q = Vec3::splat(r_) - p;
        q.max(Vec3::ZERO).length() + q.max_element().min(0.) - r_
    };
    let (nx, ny, nz, vflat) = if flat {
        (
            60usize,
            120usize,
            60usize,
            a[2].parse::<f32>().unwrap() * 1e-3,
        )
    } else {
        (200, 275, 200, 0.)
    };
    let d: Vec<f32> = if flat {
        vec![]
    } else {
        std::fs::read(&a[2])
            .unwrap()
            .chunks(4)
            .map(|b| f32::from_le_bytes(b.try_into().unwrap()))
            .collect()
    };
    let total = if flat { 0. } else { d[5] };
    let (gx, gy) = if flat {
        (0, 0)
    } else {
        (d[0] as usize, d[1] as usize)
    };
    let end = if flat {
        ny as f32 * h / vflat * 0.85
    } else {
        d[2] * total
    };
    // cubic B-spline of the freezing times
    let bw = |t: f32| {
        [
            (1. - t).powi(3) / 6.,
            (3. * t * t * t - 6. * t * t + 4.) / 6.,
            (-3. * t * t * t + 3. * t * t + 3. * t + 1.) / 6.,
            t * t * t / 6.,
        ]
    };
    let coarse = |p: Vec3| -> f32 {
        let ax = |x: f32, n: usize| {
            let y = (x - 0.5).clamp(0., n as f32 - 1.);
            let i = y.floor();
            let ix = [-1, 0, 1, 2].map(|o| (i as i32 + o).clamp(0, n as i32 - 1) as usize);
            (ix, bw(y - i))
        };
        let (ix, wx) = ax(p.x / l * gx as f32, gx);
        let (iy, wy) = ax(p.y / f_ * gy as f32, gy);
        let (iz, wz) = ax(p.z / l * gx as f32, gx);
        let mut o = 0.;
        for j in 0..4 {
            for k in 0..4 {
                for i in 0..4 {
                    o += wy[j] * wz[k] * wx[i] * d[6 + ix[i] + gx * (iz[k] + gx * iy[j])]
                }
            }
        }
        o
    };
    let (nc, rise) = if flat { (0, 0.) } else { (gx * gx * gy, d[3]) };
    let topf = |p: Vec3| -> f32 {
        let i = ((p.x / l * gx as f32) as usize).min(gx - 1);
        let k = ((p.z / l * gx as f32) as usize).min(gx - 1);
        f_ + d[6 + 2 * nc + i + gx * k].min(rise)
    };
    let exact = |p: Vec3| -> f32 {
        if flat {
            return p.y / vflat;
        }
        let dd = (-wall(p)).max(0.);
        let t = ((dd - 0.6) / 0.7).clamp(0., 1.);
        let t = t * t * (3. - 2. * t);
        let e = d[4] * dd * dd * total;
        if t == 0. {
            e
        } else {
            e + (coarse(p) * total - e) * t
        }
    };
    // ratio at a front that has moved the distance d at a speed falling as 1/d, the most that diffusion lets it reach; 15 % more where fronts meet
    let most = |p: Vec3, v: f32| {
        let d = if flat { p.y } else { (-wall(p)).max(1e-3) };
        let w = ((d - 3.) / 3.).clamp(0., 1.);
        (1.15 + 2. * w) * C0 / (K + D / (v * d))
    };
    let id = |x: usize, y: usize, z: usize| x + nx * (z + nz * y);
    let n = nx * ny * nz;
    let mut when = vec![f32::NAN; n]; // NAN: no water there
    for y in 0..ny {
        for z in 0..nz {
            for x in 0..nx {
                let p = (Vec3::new(x as f32, y as f32, z as f32) + 0.5) * h;
                if flat || (wall(p) < 0. && p.y < topf(p)) {
                    when[id(x, y, z)] = exact(p)
                }
            }
        }
    }
    // the front within a cell is smeared, or whole layers of cells would freeze at once
    let mut seed = 7u64;
    let mut rnd = move || {
        seed = seed
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        ((seed >> 40) as f32) / 16777216.
    };
    let at = |p: Vec3| -> f32 {
        let q = (p / h - 0.5).max(Vec3::ZERO);
        let (x, y, z) = (
            (q.x as usize).min(nx - 2),
            (q.y as usize).min(ny - 2),
            (q.z as usize).min(nz - 2),
        );
        let f = q - Vec3::new(x as f32, y as f32, z as f32);
        let mut o = 0.;
        let mut w = 0.;
        for j in 0..2 {
            for k in 0..2 {
                for i in 0..2 {
                    let v = when[id(x + i, y + j, z + k)];
                    if !v.is_nan() {
                        let g = (if i == 1 { f.x } else { 1. - f.x })
                            * (if j == 1 { f.y } else { 1. - f.y })
                            * (if k == 1 { f.z } else { 1. - f.z });
                        o += v * g;
                        w += g
                    }
                }
            }
        }
        if w > 0.05 {
            o / w
        } else {
            exact(p)
        }
    };
    let grad = |p: Vec3| {
        let e = h * 1.5;
        let g = |v: Vec3| (at(p + v * e) - at(p - v * e)) / (2. * e);
        Vec3::new(g(Vec3::X), g(Vec3::Y), g(Vec3::Z))
    };
    let mut ord: Vec<u32> = (0..n as u32)
        .filter(|&i| !when[i as usize].is_nan())
        .collect();
    let mut fz = when.clone();
    for &i in &ord {
        let i = i as usize;
        let (x, y, z) = (i % nx, i / (nx * nz), i / nx % nz);
        let p = (Vec3::new(x as f32, y as f32, z as f32) + 0.5) * h;
        let g = grad(p).length();
        fz[i] = (when[i] + (rnd() - 0.5) * h * g).max(0.)
    }
    ord.sort_by(|&a, &b| fz[a as usize].total_cmp(&fz[b as usize]));
    let mut e = vec![0f32; n];
    let mut de = vec![0f32; n];
    let mut solid = vec![true; n];
    for &i in &ord {
        solid[i as usize] = false
    }
    let nb = |i: usize| {
        let (x, y, z) = (i % nx, i / (nx * nz), i / nx % nz);
        [
            if x > 0 {
                i - 1
            } else if flat {
                i + nx - 1
            } else {
                i
            },
            if x < nx - 1 {
                i + 1
            } else if flat {
                i + 1 - nx
            } else {
                i
            },
            if z > 0 {
                i - nx
            } else if flat {
                i + nx * (nz - 1)
            } else {
                i
            },
            if z < nz - 1 {
                i + nx
            } else if flat {
                i - nx * (nz - 1)
            } else {
                i
            },
            if y > 0 { i - nx * nz } else { i },
            if y < ny - 1 { i + nx * nz } else { i },
        ]
    };
    // cells of the gas layer in front of p: indices and the area they stand for
    let layer = |p: Vec3, u: Vec3, rad: f32, solid: &[bool], out: &mut Vec<usize>| -> f32 {
        out.clear();
        let (lo, hi) = (-0.1f32, 0.3f32);
        let m = ((hi.max(rad) + rad) / h).ceil() as i32;
        let c = (p / h - 0.5).round();
        let mut cnt = 0;
        for j in -m..=m {
            for k in -m..=m {
                for i in -m..=m {
                    let q = c + Vec3::new(i as f32, j as f32, k as f32);
                    let v = (q + 0.5) * h - p;
                    let s = v.dot(u);
                    if s < lo || s > hi || (v - u * s).length_squared() > rad * rad {
                        continue;
                    }
                    if q.x < 0.
                        || q.y < 0.
                        || q.z < 0.
                        || q.x >= nx as f32
                        || q.y >= ny as f32
                        || q.z >= nz as f32
                    {
                        continue;
                    }
                    cnt += 1;
                    let i = id(q.x as usize, q.y as usize, q.z as usize);
                    if !solid[i] {
                        out.push(i)
                    }
                }
            }
        }
        cnt as f32 * h * h * h / (hi - lo)
    };
    let dt = if flat {
        (0.25 * h / vflat).min(0.15)
    } else {
        (0.1 * total / 454.7).min(0.8)
    };
    let mut t = 0.;
    let mut head = 0;
    let mut live: Vec<B> = vec![];
    let mut done: Vec<B> = vec![];
    let mut buf = vec![];
    let mut lastp = 0.;
    let mut maxc = 0f32;
    let mut gas = 0f64;
    while t < end {
        t += dt;
        while head < ord.len() && fz[ord[head] as usize] <= t {
            let i = ord[head] as usize;
            head += 1;
            solid[i] = true;
            let (x, y, z) = (i % nx, i / (nx * nz), i / nx % nz);
            let p = (Vec3::new(x as f32, y as f32, z as f32) + 0.5) * h;
            let g = grad(p);
            let v = 1. / g.length().max(1e-3);
            let u = g.normalize_or(Vec3::Y);
            let ns = nb(i);
            let near: f32 = e[i]
                + ns.iter()
                    .map(|&j| if solid[j] { 0. } else { e[j] })
                    .sum::<f32>()
                    * 0.3;
            let mut cf = C0 + e[i] * h * v / D;
            if C0 + near * 2. * h * v / D > CRIT * 0.8 {
                let ar = layer(p, u, 0.11, &solid, &mut buf);
                let m = (buf.iter().map(|&j| e[j]).sum::<f32>() + e[i]) * h * h * h / ar.max(1e-9);
                cf = (C0 + m * v / D).min(most(p, v));
                maxc = maxc.max(cf);
                let j = J0 * ((cf - CRIT) / WIDTH).min(4.).exp();
                if cf > CRIT * 0.85 && rnd() < j * h * h * h / v {
                    let q = p + Vec3::new(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5) * h;
                    if !live
                        .iter()
                        .rev()
                        .take(3000)
                        .any(|b| (b.p + b.u * b.s - q).length() < b.r + 0.02)
                    {
                        let (vc, slope) = ((5. + 20. * rnd()) * 1e-3, 0.2 + 0.2 * rnd());
                        live.push(B {
                            vc,
                            slope,
                            top: 0.,
                            shut: false,
                            p: q + u * ((t - at(q)) * v),
                            u,
                            s: 0.,
                            r: RMIN,
                            k: vec![(0., RMIN)],
                        })
                    }
                }
            }
            let give = (e[i] + C0 - K * cf).max(0.);
            e[i] = 0.;
            let fr = ns.iter().filter(|&&j| j != i && !solid[j]).count();
            if fr > 0 {
                for &j in &ns {
                    if j != i && !solid[j] {
                        e[j] += give / fr as f32
                    }
                }
            }
        }
        // diffusion in the water near the front
        let win =
            ord[head..].partition_point(|&i| fz[i as usize] <= t + 20. * (total / 454.7).max(1.));
        let act = &ord[head..head + win];
        let kd = D * dt / (h * h);
        for &i in act {
            let i = i as usize;
            let c = e[i];
            let mut q = 0.;
            for j in nb(i) {
                if !solid[j] {
                    q += e[j] - c
                }
            }
            de[i] = kd * q
        }
        for &i in act {
            let i = i as usize;
            e[i] += de[i];
            de[i] = 0.
        }
        // bubbles
        let mut keep = vec![];
        for mut b in live.drain(..) {
            let q = b.p + b.u * b.s;
            let g = grad(q);
            let v = 1. / g.length().max(1e-3);
            let ds = ((t - at(q)) * v).clamp(0., 3. * v * dt + 0.02);
            let ar = layer(q, b.u, 0.11f32.max(b.r + 0.06), &solid, &mut buf);
            let have: f32 = buf.iter().map(|&j| e[j]).sum::<f32>() * h * h * h;
            let m = have / ar.max(1e-9);
            let cf = (C0 + m * v / D).min(most(q, v));
            let del = D / v;
            let sub = 8;
            let mut take = 0.;
            for _ in 0..sub {
                let x = b.r / del;
                let cb = 1. + (cf - 1.).max(0.) * (1. - (-x).exp()) / x;
                let eq = 1. + 0.0015 / b.r; // surface tension
                let mut gain =
                    2. * std::f32::consts::PI * b.r * D * S * (cb - eq) * dt / sub as f32;
                if gain > 0. {
                    gain = gain.min((have * S * 0.5 - take).max(0.))
                }
                take += gain.max(0.);
                let area = std::f32::consts::PI * b.r * b.r;
                if b.shut {
                    let need = area * ds / sub as f32 * (1. - 2. * b.slope * (b.top / b.r).powi(2));
                    take -= gain.max(0.);
                    gain = gain.max(0.).min(need); // below 0: air goes back into the water
                    take += gain
                }
                b.r += (gain - area * ds / sub as f32) / (2. * area).max(1e-9);
                b.s += ds / sub as f32;
                b.top = b.top.max(b.r);
                if v > b.vc && b.r < 0.97 * b.top {
                    b.shut = true
                }
                if b.r < RMIN * 0.8 {
                    break;
                }
                b.k.push((b.s, b.r));
            }
            if have > 0. {
                let f = 1. - take / S / have;
                for &j in &buf {
                    e[j] *= f
                }
            }
            gas += take as f64;
            if b.r < RMIN * 0.8 {
                if b.k.len() > 3 {
                    done.push(b)
                }
            } else {
                keep.push(b)
            }
        }
        live = keep;
        if t - lastp > end / 8. {
            lastp = t;
            eprintln!(
                "t {t:.0} live {} done {} max ratio {maxc:.0}",
                live.len(),
                done.len()
            );
            maxc = 0.
        }
    }
    let nl = live.len();
    for b in live.iter_mut() {
        let (s, r) = *b.k.last().unwrap();
        for i in 1..=6 {
            let q = i as f32 / 6.;
            b.k.push((s + r * q, r * (1. - q * q).max(0.).sqrt()))
        }
    }
    let all: Vec<&B> = done.iter().chain(live.iter()).collect();
    let mut st: Vec<(f32, f32)> = all
        .iter()
        .map(|b| {
            (
                b.k.iter().fold(0f32, |m, k| m.max(k.1)) * 2e3,
                b.k.last().unwrap().0 * 1e3,
            )
        })
        .filter(|x| x.0 > 12.)
        .collect();
    let c = st.len().max(1);
    st.sort_by(|a, b| a.0.total_cmp(&b.0));
    let dm = st.get(c / 2).map_or(0., |x| x.0);
    let d9 = st.get(c * 9 / 10).map_or(0., |x| x.0);
    let mut ra: Vec<f32> = st.iter().map(|x| x.1 / x.0).collect();
    ra.sort_by(f32::total_cmp);
    println!("{} bubbles>12um {} (attached {nl}) diameter um median {dm:.0} p90 {d9:.0}, length/diameter median {:.1} p90 {:.1}, gas mm3 {gas:.2}",a[2],c,ra.get(c/2).unwrap_or(&0.),ra.get(c*9/10).unwrap_or(&0.));
    for (name, thread) in [("eggs", false), ("threads", true)] {
        let mut x: Vec<(f32, f32)> = st
            .iter()
            .filter(|x| (x.1 > 6. * x.0) == thread)
            .copied()
            .collect();
        let m = x.len() / 2;
        if x.is_empty() {
            continue;
        }
        let w = x[m].0;
        x.sort_by(|a, b| (a.1 / a.0).total_cmp(&(b.1 / b.0)));
        println!(
            "   {} {name}: diameter um {w:.0}, length/diameter {:.1}",
            x.len(),
            x[m].1 / x[m].0
        )
    }
    if flat {
        println!(
            "   per mm3 {:.1}",
            c as f32 / (nx as f32 * nz as f32 * h * h * 0.85 * ny as f32 * h)
        );
    } else {
        // area (width times length) of the bubbles and their width by the share of the water that was still liquid
        let at = [1., 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0.05, -1.];
        let mut sum = [(0f32, 0f32, 0f32); 10];
        let mut long = [(0f32, 0f32); 10];
        let bin = |l: f32| at[1..].iter().position(|&x| l >= x).unwrap();
        for i in 0..nc {
            if d[6 + i] > 0. {
                sum[bin(d[6 + nc + i])].0 += l * l * f_ / nc as f32
            }
        }
        for b in &all {
            let m = 2. * b.k.iter().fold(0f32, |m, k| m.max(k.1));
            let thread = b.k.last().unwrap().0 > 3. * 2. * m;
            for w in b.k.windows(2) {
                let p = b.p + b.u * (0.5 * (w[0].0 + w[1].0));
                let g = |x: f32, s: f32, n: usize| ((x / s * n as f32).max(0.) as usize).min(n - 1);
                let ar = (w[1].0 - w[0].0) * (w[0].1 + w[1].1);
                let n = bin(d[6 + nc + g(p.x, l, gx) + gx * (g(p.z, l, gx) + gx * g(p.y, f_, gy))]);
                if thread {
                    long[n].0 += ar;
                    long[n].1 += ar * m
                }
                let q = &mut sum[n];
                q.1 += ar;
                q.2 += ar * m
            }
        }
        for (i, q) in sum.iter().enumerate() {
            println!(
                "liquid share {:.2}-{:.2}: {:.3} mm2/mm3, width {:.3} mm, in threads {:.3}, their width {:.3}, eggs width {:.3}",
                at[i],
                at[i + 1].max(0.),
                q.1 / q.0,
                q.2 / q.1.max(1e-9),
                long[i].0 / q.0,
                long[i].1 / long[i].0.max(1e-9),
                (q.2 - long[i].1) / (q.1 - long[i].0).max(1e-9)
            )
        }
        if a.len() < 4 {
            return;
        }
        let mut o = std::io::BufWriter::new(std::fs::File::create(&a[3]).unwrap());
        let mut w = |x: f32| o.write_all(&x.to_le_bytes()).unwrap();
        for b in all {
            let m = b.k.iter().fold(0f32, |m, k| m.max(k.1));
            if m < 0.005 {
                continue;
            }
            let len = b.k.last().unwrap().0;
            let step = (m * 0.22).max(len / 60.);
            let mut ks: Vec<(f32, f32)> = vec![(-RMIN, 0.), (0., b.k[0].1)];
            for (i, &k) in b.k.iter().enumerate() {
                let z = ks.last().unwrap();
                if k.0 - z.0 > step
                    || (k.1 - z.1).abs() > m * 0.15 && k.0 > z.0 + 1e-4
                    || i + 1 == b.k.len() && k.0 > z.0 + 1e-4
                {
                    ks.push(k)
                }
            }
            let z = ks.last_mut().unwrap();
            if z.1 < m * 0.3 {
                z.0 += z.1;
                z.1 = 0.
            } else {
                let q = (z.0 + z.1 * 0.3, 0.);
                ks.push(q)
            }
            w(ks.len() as f32);
            for v in [b.p, b.u] {
                for x in v.to_array() {
                    w(x)
                }
            }
            for k in ks {
                w(k.0);
                w(k.1)
            }
        }
    }
}
