(function(root) {
  "use strict";
  var SR = 16e3, HOP = 80, WIN = 480, NF = 1024, HZ = SR / NF;
  var P = { VTH: 0.45, RISE: 10, TOPDB: 24, DIP: 2, SEP: 0.07, BIAS: 0.032, SIXW: 0.4, SUBW: 0.45, VOW: 0, XDB: 6, XDIP: 6, TICKDB: 12, TICKBIAS: -94e-4, PRE: 0.25, POST: 0.2 };
  function fft(re, im) {
    var n = re.length, i, j, b, t;
    for (i = 1, j = 0; i < n; i++) {
      b = n >> 1;
      for (; j & b; b >>= 1) j ^= b;
      j ^= b;
      if (i < j) {
        t = re[i];
        re[i] = re[j];
        re[j] = t;
        t = im[i];
        im[i] = im[j];
        im[j] = t;
      }
    }
    for (var l = 2; l <= n; l <<= 1) {
      var a = -2 * Math.PI / l, h = l / 2;
      for (var k = 0; k < h; k++) {
        var c = Math.cos(a * k), s = Math.sin(a * k);
        for (i = 0; i < n; i += l) {
          var p = i + k + h, xr = re[p] * c - im[p] * s, xi = re[p] * s + im[p] * c;
          re[p] = re[i + k] - xr;
          im[p] = im[i + k] - xi;
          re[i + k] += xr;
          im[i + k] += xi;
        }
      }
    }
  }
  var HANN = new Float32Array(WIN);
  for (var i0 = 0; i0 < WIN; i0++) HANN[i0] = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i0 + 0.5) / WIN);
  var RW = function() {
    var re = new Float32Array(NF), im = new Float32Array(NF), k;
    for (k = 0; k < WIN; k++) re[k] = HANN[k];
    fft(re, im);
    for (k = 0; k < NF; k++) {
      re[k] = re[k] * re[k] + im[k] * im[k];
      im[k] = 0;
    }
    fft(re, im);
    var o = new Float32Array(NF / 2);
    for (k = 0; k < NF / 2; k++) o[k] = re[k] / re[0];
    return o;
  }();
  var LMIN = Math.floor(SR / 550), LMAX = Math.ceil(SR / 75);
  function band(Pw, f0, f1) {
    var a = Math.max(1, Math.round(f0 / HZ)), b = Math.min(NF / 2, Math.round(f1 / HZ)), s = 0;
    for (var k = a; k <= b; k++) s += Pw[k];
    return s;
  }
  function Front(inSr) {
    this.inSr = inSr;
    this.step = inSr / SR;
    this.pos = 0;
    this.prev = 0;
    this.buf = new Float32Array(WIN * 4);
    this.n = 0;
    this.t0 = null;
    this.cnt = 0;
    this.frames = { t: [], db: [], v: [], vf: [], hf: [], tk: [] };
    this.re = new Float32Array(NF);
    this.im = new Float32Array(NF);
    this.Pw = new Float32Array(NF / 2 + 1);
    var fc = Math.min(7e3, inSr * 0.45), w = 2 * Math.PI * fc / inSr, q = 0.707, al = Math.sin(w) / (2 * q), cw = Math.cos(w), a0 = 1 + al;
    this.bq = [(1 - cw) / 2 / a0, (1 - cw) / a0, (1 - cw) / 2 / a0, -2 * cw / a0, (1 - al) / a0];
    this.z1 = 0;
    this.z2 = 0;
    this.lastIn = 0;
    this.inT = null;
    this.toff = 0;
  }
  Front.prototype.feed = function(x, tStart) {
    if (this.inT == null) {
      this.inT = tStart;
      this.pos = 0;
    }
    var b = this.bq, z1 = this.z1, z2 = this.z2;
    for (var i = 0; i < x.length; i++) {
      var v = x[i], y = b[0] * v + z1;
      z1 = b[1] * v - b[3] * y + z2;
      z2 = b[2] * v - b[4] * y;
      while (this.pos <= this.cnt) {
        var fr = this.pos - (this.cnt - 1), s = this.prev + (y - this.prev) * fr;
        this.push(s);
        this.pos += this.step;
      }
      this.prev = y;
      this.cnt++;
    }
    this.z1 = z1;
    this.z2 = z2;
  };
  Front.prototype.push = function(s) {
    if (this.n >= this.buf.length) {
      this.buf.copyWithin(0, this.n - WIN, this.n);
      this.n = WIN;
    }
    this.buf[this.n++] = s;
    this.outN = (this.outN || 0) + 1;
    this.sinceHop = (this.sinceHop || 0) + 1;
    if (this.n >= WIN && this.sinceHop >= HOP) {
      this.sinceHop = 0;
      this.frame(this.n - WIN, this.inT + (this.outN - WIN / 2) / SR + this.toff);
    }
  };
  Front.prototype.frame = function(off, t) {
    var re = this.re, im = this.im, Pw = this.Pw, k;
    for (k = 0; k < WIN; k++) {
      re[k] = this.buf[off + k] * HANN[k];
      im[k] = 0;
    }
    for (k = WIN; k < NF; k++) {
      re[k] = 0;
      im[k] = 0;
    }
    fft(re, im);
    for (k = 0; k <= NF / 2; k++) Pw[k] = re[k] * re[k] + im[k] * im[k];
    var eS = band(Pw, 150, 4e3), eA = band(Pw, 650, 1500), eL = band(Pw, 200, 550), eH = band(Pw, 1900, 4e3), eT = band(Pw, 150, 7800), eHF = band(Pw, 3e3, 7800);
    for (k = 0; k < NF; k++) {
      re[k] = k <= NF / 2 ? Pw[k] : Pw[NF - k];
      im[k] = 0;
    }
    fft(re, im);
    var r0 = re[0] || 1e-20, v = 0;
    if (r0 > 1e-12) for (k = LMIN; k <= LMAX; k++) {
      if (re[k] >= re[k - 1] && re[k] >= re[k + 1]) {
        var c = re[k] / r0 / RW[k];
        if (c > v) v = c;
      }
    }
    var F = this.frames, e = 1e-12;
    F.t.push(t);
    F.db.push(10 * Math.log10(eS + e) + 90);
    F.v.push(Math.min(1, v));
    F.vf.push(Math.log10(eA + e) - 0.5 * (Math.log10(eL + e) + Math.log10(eH + e)));
    F.hf.push(eHF / (eT + e));
    F.tk.push((band(Pw, 850, 910) + band(Pw, 1290, 1350)) / (eS + e));
  };
  Front.prototype.trim = function(tKeep) {
    var F = this.frames, i = 0;
    while (i < F.t.length && F.t[i] < tKeep) i++;
    if (i > 0) for (var k in F) F[k].splice(0, i);
  };
  var SUB = { q: [0], e: [0, 0.5], s: [0, 0.25, 0.5, 0.75], r: [] }, VOW = { q: ["a"], e: ["i", "i"], s: ["i", "a", "i", "a"], r: [] };
  function expected(seq, spb) {
    var o = [], b = 0;
    seq.forEach(function(k, bi) {
      (SUB[k] || []).forEach(function(f, j) {
        o.push({ b: b + f, beat: b, tok: k, ti: bi, j, lev: f === 0 ? "beat" : k === "e" ? "eighth" : "sixteenth", vow: VOW[k][j], t: (b + f) * spb });
      });
      b += k === "r" || k === "q" || k === "e" || k === "s" ? 1 : 1;
    });
    return o;
  }
  function pct(a, p) {
    if (!a.length) return 0;
    var s = a.slice().sort(function(x, y) {
      return x - y;
    });
    return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))];
  }
  function syllables(F, ta, tb, fa, fb) {
    var i, idx = [];
    for (i = 0; i < F.t.length; i++) if (F.t[i] >= ta - 0.1 && F.t[i] <= tb + 0.1) idx.push(i);
    var fl = [];
    for (i = 0; i < F.t.length; i++) if (F.t[i] >= fa && F.t[i] <= fb) fl.push(F.db[i]);
    var n = idx.length, db = new Float32Array(n), v = new Float32Array(n), t = new Float64Array(n);
    for (i = 0; i < n; i++) {
      var s = 0, c = 0;
      for (var d = -2; d <= 2; d++) {
        var q = idx[i] + d;
        if (q >= 0 && q < F.t.length) {
          s += F.db[q];
          c++;
        }
      }
      db[i] = s / c;
      v[i] = F.v[idx[i]];
      t[i] = F.t[idx[i]];
    }
    var floor = fl.length > 8 ? pct(fl, 0.2) : pct(Array.prototype.slice.call(db), 0.1), top = pct(Array.prototype.slice.call(db), 0.97), th = Math.max(floor + P.RISE, top - P.TOPDB);
    var pk = [], nonVoice = 0, W = 8;
    for (i = W; i < n - W; i++) {
      if (db[i] < th) continue;
      var m = true;
      for (var d2 = -W; d2 <= W && m; d2++) {
        if (d2 < 0 && db[i + d2] > db[i]) m = false;
        if (d2 > 0 && db[i + d2] >= db[i]) m = false;
      }
      if (!m) continue;
      var vv = 0;
      for (d2 = -6; d2 <= 10; d2++) {
        var q2 = i + d2;
        if (q2 >= 0 && q2 < n && v[q2] > vv && db[q2] > th - 6) vv = v[q2];
      }
      if (vv >= P.VTH) pk.push(i);
      else nonVoice++;
    }
    var ch = true;
    while (ch && pk.length > 1) {
      ch = false;
      for (var a = 0; a < pk.length - 1; a++) {
        var p1 = pk[a], p2 = pk[a + 1], mn = 1e9;
        for (i = p1; i <= p2; i++) if (db[i] < mn) mn = db[i];
        if (Math.min(db[p1], db[p2]) - mn < P.DIP || t[p2] - t[p1] < P.SEP) {
          pk.splice(db[p1] >= db[p2] ? a + 1 : a, 1);
          ch = true;
          break;
        }
      }
    }
    var out = [];
    for (a = 0; a < pk.length; a++) {
      var p = pk[a], lo = a > 0 ? pk[a - 1] : Math.max(0, p - 40), vi = p;
      for (i = lo; i <= p; i++) if (db[i] < db[vi]) vi = i;
      var tg = Math.max(db[vi] + 0.5 * (db[p] - db[vi]), db[p] - 15), on = vi;
      for (i = vi; i <= p; i++) {
        if (db[i] >= tg) {
          on = i;
          break;
        }
      }
      var tOn = on > 0 && db[on] > db[on - 1] ? t[on - 1] + (t[on] - t[on - 1]) * (tg - db[on - 1]) / (db[on] - db[on - 1]) : t[on];
      out.push({ t: tOn - P.BIAS, peak: t[p], db: db[p], gi: idx[p], dip: db[p] - db[vi] });
    }
    return { syl: out, floor, th, top, nonVoice };
  }
  function vowelOf(F, t0, t1) {
    var s = 0, c = 0;
    for (var i = 0; i < F.t.length; i++) {
      var t = F.t[i];
      if (t < t0) continue;
      if (t > t1) break;
      if (F.v[i] >= P.VTH) {
        s += F.vf[i];
        c++;
      }
    }
    return c ? s / c : null;
  }
  function score(F, o) {
    var spb = o.spb, lat = o.lat || 0, E = expected(o.seq, spb), L = o.seq.length, tEnd = o.t0 + L * spb;
    var S = syllables(F, o.t0 - P.PRE + lat, tEnd + P.POST + lat, o.t0 - 4 * spb + lat + 0.1, o.t0 - 0.05 + lat);
    var six = spb / 4, j, k;
    for (j = 0; j < E.length; j++) {
      var gp = j > 0 ? E[j].t - E[j - 1].t : 1e9, gn = j < E.length - 1 ? E[j + 1].t - E[j].t : 1e9;
      var el = Math.min(o.tol.early, P.SUBW * gp), ll = Math.min(o.tol.late, P.SUBW * gn);
      if (E[j].lev === "sixteenth" || E[j].tok === "s") {
        el = Math.min(el, P.SIXW * six);
        ll = Math.min(ll, P.SIXW * six);
      }
      E[j].early = el;
      E[j].late = ll;
      E[j].hit = false;
      E[j].off = null;
      E[j].near = null;
    }
    var det = S.syl.map(function(s) {
      return { t: s.t - lat - o.t0, used: false, db: s.db, dip: s.dip };
    });
    for (j = 0; j < E.length; j++) {
      var best = -1, bd = 1e9;
      for (k = 0; k < det.length; k++) {
        if (det[k].used) continue;
        var d = det[k].t - E[j].t;
        if (d >= -E[j].early && d <= E[j].late && Math.abs(d) < bd) {
          bd = Math.abs(d);
          best = k;
        }
      }
      if (best >= 0) {
        det[best].used = true;
        E[j].hit = true;
        E[j].off = det[best].t - E[j].t;
        var nx = j < E.length - 1 ? E[j + 1].t : E[j].t + spb, ta = o.t0 + lat + det[best].t;
        E[j].vf = vowelOf(F, ta + 0.015, Math.min(ta + 0.09, o.t0 + lat + nx - 0.01));
        E[j].heardVow = E[j].vf == null ? null : E[j].vf > P.VOW ? "a" : "i";
      }
    }
    for (j = 0; j < E.length; j++) if (!E[j].hit) {
      var nb = null, nd = 1e9, nk = -1;
      for (k = 0; k < det.length; k++) {
        if (det[k].used || det[k].attr) continue;
        var d3 = det[k].t - E[j].t;
        if (Math.abs(d3) < nd && Math.abs(d3) < spb * 0.5) {
          nd = Math.abs(d3);
          nb = d3;
          nk = k;
        }
      }
      E[j].near = nb;
      if (nk >= 0) det[nk].attr = true;
    }
    var mdb = det.filter(function(d2) {
      return d2.used;
    }).map(function(d2) {
      return d2.db;
    }), ref = mdb.length ? pct(mdb, 0.5) : S.top, loud = function(d2) {
      return d2.db >= ref - P.XDB && d2.dip >= P.XDIP;
    };
    var beats = [];
    for (var b = 0; b < L; b++) {
      var ex = E.filter(function(e) {
        return e.beat === b;
      }), tok = o.seq[b];
      var extra = det.filter(function(d2) {
        return !d2.used && !d2.attr && loud(d2) && d2.t >= b * spb - (b === 0 ? 0.2 : 0) && d2.t < (b + 1) * spb;
      }).length;
      var miss = ex.filter(function(e) {
        return !e.hit;
      }).length, ok, why = "";
      if (tok === "r") {
        var talk = det.filter(function(d2) {
          return !d2.used && !d2.attr && loud(d2) && d2.t >= b * spb - (b === 0 ? 0.2 : 0) && d2.t < (b + 1) * spb;
        }).length;
        ok = talk === 0;
        why = ok ? "" : "talked in rest";
      } else {
        ok = miss === 0 && extra === 0;
        if (!ok) {
          var ne = ex.filter(function(e) {
            return !e.hit && e.near != null;
          });
          why = miss && ne.length ? ne[0].near < 0 ? "early" : "late" : miss ? "missed" : "extra sound";
        }
      }
      beats.push({ tok, ok, why, miss, extra });
    }
    var nOk = beats.filter(function(x) {
      return x.ok;
    }).length, vc = E.filter(function(e) {
      return e.hit && e.heardVow != null;
    }), vok = vc.filter(function(e) {
      return e.heardVow === e.vow;
    }).length;
    var heard = det.length, usedN = det.filter(function(d2) {
      return d2.used;
    }).length, xl = det.filter(function(d2) {
      return !d2.used && !d2.attr && loud(d2) && d2.t > -0.2 && d2.t < L * spb;
    }).length;
    return {
      beats,
      exp: E,
      okBeats: nOk,
      nBeats: L,
      frac: nOk / L,
      stars: nOk >= L ? 3 : nOk >= L - 1 ? 2 : nOk >= L - 2 ? 1 : 0,
      matched: E.filter(function(e) {
        return e.hit;
      }).length,
      expected: E.length,
      heard,
      extra: xl,
      quietExtra: heard - usedN - xl,
      nonVoice: S.nonVoice,
      vowelOk: vok,
      vowelN: vc.length,
      floor: S.floor,
      th: S.th,
      syl: det.map(function(d2) {
        return d2.t;
      })
    };
  }
  function tickLat(F, ticks) {
    var fl = [], i, k, on = [];
    for (i = 0; i < F.t.length; i++) if (F.t[i] >= ticks[0] - 0.4 && F.t[i] < ticks[0] - 0.05) fl.push(F.db[i]);
    var floor = fl.length > 5 ? pct(fl, 0.5) : null;
    if (floor == null) return null;
    for (k = 0; k < ticks.length; k++) {
      var te = ticks[k], pk = -1, pd = -1e9;
      for (i = 0; i < F.t.length; i++) {
        var t = F.t[i];
        if (t < te - 0.03) continue;
        if (t > te + 0.3) break;
        if (F.tk[i] > 0.5 && F.db[i] > pd) {
          pd = F.db[i];
          pk = i;
        }
      }
      if (pk < 0 || pd < floor + P.TICKDB) continue;
      var lo = pk;
      while (lo > 0 && F.t[lo - 1] >= te - 0.03 && F.db[lo - 1] > floor + 0.5 * (pd - floor)) lo--;
      var tg = floor + 0.5 * (pd - floor), t1 = lo > 0 && F.db[lo] > F.db[lo - 1] ? F.t[lo - 1] + (F.t[lo] - F.t[lo - 1]) * (tg - F.db[lo - 1]) / (F.db[lo] - F.db[lo - 1]) : F.t[lo];
      on.push(t1 - te - P.TICKBIAS);
    }
    if (on.length < 3) return null;
    var srt = on.slice().sort(function(a, b) {
      return a - b;
    }), med = srt[srt.length >> 1], ok = on.filter(function(v) {
      return Math.abs(v - med) < 0.025;
    });
    if (ok.length < 3) return null;
    var m = ok.reduce(function(a, b) {
      return a + b;
    }, 0) / ok.length;
    return m < -0.1 || m > 0.3 ? null : { lat: m, raw: m, n: ok.length };
  }
  var Core = { tickLat, P, SR, HOP, Front, expected, syllables, score, SUB, VOW };
  var RA = root.ReadAloud = root.ReadAloud || {};
  RA.Core = Core;
  RA.Live = {
    front: null,
    node: null,
    on: false,
    off: null,
    mode: "",
    start: function() {
      var MC = root.MicCore, BB = root.BB;
      this.stop();
      if (!MC || !MC.ctx || !MC.src || !BB || !BB.ac) return false;
      var self = this, ctx = MC.ctx;
      this.front = new Front(ctx.sampleRate);
      this.off = null;
      this.on = true;
      this.n = 0;
      var hist = [], feed = function(x, micT) {
        if (!self.on) return;
        var d = BB.ac.currentTime - (micT + x.length / ctx.sampleRate);
        hist.push(d);
        if (hist.length > 70) hist.shift();
        var hs = hist.slice().sort(function(a, b) {
          return a - b;
        }), o = hs[Math.floor(hs.length * 0.1)];
        self.off = o;
        self.n++;
        self.front.toff = o;
        self.front.feed(x, micT);
        var F = self.front.frames;
        if (F.t.length > 3e3) self.front.trim(F.t[F.t.length - 1] - 12);
      };
      var code = "class RA extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1024);this.n=0;this.f=0}process(i){const x=i[0]&&i[0][0];if(x){if(this.n===0)this.f=currentFrame;this.b.set(x,this.n);this.n+=x.length;if(this.n>=1024){this.port.postMessage({f:this.f,x:this.b.slice(0,this.n)});this.n=0}}return true}}registerProcessor('ra-tap',RA)";
      var sp = function() {
        try {
          var n = ctx.createScriptProcessor(1024, 1, 1);
          n.onaudioprocess = function(e) {
            var x = e.inputBuffer.getChannelData(0);
            feed(new Float32Array(x), ctx.currentTime - x.length / ctx.sampleRate);
          };
          MC.src.connect(n);
          n.connect(MC.sink || ctx.destination);
          self.node = n;
          self.mode = "script";
        } catch (e) {
          self.mode = "none";
          self.on = false;
        }
      };
      if (ctx.audioWorklet && root.AudioWorkletNode && root.Blob && root.URL) {
        if (!RA._mod || RA._mod.ctx !== ctx) RA._mod = { ctx, p: ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: "application/javascript" }))) };
        RA._mod.p.then(function() {
          if (!self.on) return;
          var n = new AudioWorkletNode(ctx, "ra-tap", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
          n.port.onmessage = function(e) {
            feed(e.data.x, e.data.f / ctx.sampleRate);
          };
          MC.src.connect(n);
          n.connect(MC.sink || ctx.destination);
          self.node = n;
          self.mode = "worklet";
        }).catch(sp);
      } else sp();
      return true;
    },
    frames: function() {
      return this.front ? this.front.frames : null;
    },
    stop: function() {
      this.on = false;
      if (this.node) {
        try {
          this.node.disconnect();
        } catch (e) {
        }
        try {
          root.MicCore.src.disconnect(this.node);
        } catch (e) {
        }
        if (this.node.port) this.node.port.onmessage = null;
        this.node.onaudioprocess = null;
      }
      this.node = null;
    }
  };
  if (typeof module === "object" && module.exports) module.exports = RA;
})(typeof window !== "undefined" ? window : globalThis);
