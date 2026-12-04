(() => {
  function Le(t) {
    return (
      t instanceof Uint8Array ||
      (ArrayBuffer.isView(t) &&
        t.constructor.name === "Uint8Array" &&
        "BYTES_PER_ELEMENT" in t &&
        t.BYTES_PER_ELEMENT === 1)
    );
  }
  var ue = (t) => (t ? `"${t}" ` : "");
  function m(t, e = "") {
    if (typeof t != "number")
      throw new TypeError(ue(e) + "expected number, got " + typeof t);
    if (!Number.isSafeInteger(t) || t < 0)
      throw new RangeError(ue(e) + "expected integer >= 0, got " + t);
    return t;
  }
  function Y(t, e, n = "") {
    if (Le(t) && (e === void 0 || t.length === e)) return t;
    e !== void 0 && m(e, "length");
    let o = Le(t),
      c = e !== void 0 ? ` of length ${e}` : "",
      r = o ? `length=${t.length}` : `type=${typeof t}`,
      d = ue(n) + "expected Uint8Array" + c + ", got " + r;
    throw o ? new RangeError(d) : new TypeError(d);
  }
  function re(t) {
    if (typeof t != "function" || typeof t.create != "function")
      throw new TypeError("expected hash wrapped by utils.createHasher");
    if ((m(t.outputLen), m(t.blockLen), t.outputLen < 1 || t.blockLen < 1))
      throw new Error("hash blockLen / outputLen must be >= 1");
  }
  var De = (t, e) => {
      if (t === null || typeof t != "object" || Array.isArray(t))
        throw new TypeError(
          (e === "object" ? "" : `"${e}" `) +
            "expected object, got type=" +
            typeof t,
        );
    },
    Ee = (t, e) => {
      De(t, e);
      let n = Object.getPrototypeOf(t);
      if (n !== Object.prototype && n !== null)
        throw new TypeError(`"${e}" expected plain object`);
      if (Object.hasOwn(t, "__proto__"))
        throw new TypeError(`"${e}.__proto__" is not allowed`);
    };
  function Z(t, e = !0) {
    if (t.destroyed) throw new Error("hash was destroyed");
    if (e && t.finished) throw new Error("digest() was already called");
  }
  function se(t, e) {
    Y(t, void 0, "output");
    let n = e.outputLen;
    if (!(t.length >= n))
      throw new RangeError('"output" expected length >= ' + n);
  }
  function ie(t) {
    return new Uint32Array(
      t.buffer,
      t.byteOffset,
      Math.floor(t.byteLength / 4),
    );
  }
  function g(...t) {
    for (let e = 0; e < t.length; e++) t[e].fill(0);
  }
  function ee(t) {
    return new DataView(t.buffer, t.byteOffset, t.byteLength);
  }
  function S(t, e) {
    return (t << (32 - e)) | (t >>> e);
  }
  function x(t, e) {
    return (t << e) | ((t >>> (32 - e)) >>> 0);
  }
  var je = new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68;
  function Fe(t) {
    return (
      ((t << 24) & 4278190080) |
      ((t << 8) & 16711680) |
      ((t >>> 8) & 65280) |
      ((t >>> 24) & 255)
    );
  }
  function Me(t) {
    for (let e = 0; e < t.length; e++) t[e] = Fe(t[e]);
    return t;
  }
  var he = je ? (t) => t : Me,
    Ne =
      typeof Uint8Array.from([]).toHex == "function" &&
      typeof Uint8Array.fromHex == "function",
    Re = Array.from({ length: 256 }, (t, e) => e.toString(16).padStart(2, "0"));
  function Ae(t) {
    if ((Y(t), Ne)) return t.toHex();
    let e = "";
    for (let n = 0; n < t.length; n++) e += Re[t[n]];
    return e;
  }
  function $e(t) {
    let e = globalThis;
    if (typeof e.scheduler?.yield == "function") {
      let n = e.scheduler.yield();
      return (t && n.catch(t), n);
    }
    return new Promise((n) => e.setTimeout(n, 0));
  }
  async function ae(t, e, n, o) {
    if ((m(t, "iters"), m(e, "tick"), typeof n != "function"))
      throw new TypeError("callback must be a function");
    let c = Date.now();
    for (let r = 0; r < t; r++) {
      n(r);
      let d = Date.now() - c;
      (d >= 0 && d < e) || (await $e(o), (c = Date.now()));
    }
  }
  function Ke(t) {
    if (typeof t != "string") throw new TypeError("string expected");
    let e = new TextEncoder().encode(t);
    try {
      return new Uint8Array(e);
    } finally {
      g(e);
    }
  }
  function xe(t, e = "") {
    return typeof t == "string" ? Ke(t) : Y(t, void 0, e);
  }
  function ne(t, e, n = "opts") {
    return (
      Ee(t, "defaults"),
      e !== void 0 && Ee(e, n),
      Object.assign(Object.create(null), t, e)
    );
  }
  function He(t, e = {}) {
    if (typeof t != "function")
      throw new TypeError('"hashCons" expected function, got type=' + typeof t);
    e = ne({}, e, "info");
    let n = (c, r) => t(r).update(c).digest(),
      o = t(void 0);
    return (
      (n.outputLen = o.outputLen),
      (n.blockLen = o.blockLen),
      (n.canXOF = o.canXOF),
      (n.create = (c) => t(c)),
      Object.assign(n, e),
      Object.freeze(n)
    );
  }
  var _e = (t) => ({
    oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, t]),
  });
  var de = class {
      oHash;
      iHash;
      blockLen;
      outputLen;
      canXOF = !1;
      finished = !1;
      destroyed = !1;
      constructor(e, n) {
        if (
          (re(e),
          Y(n, void 0, "key"),
          (this.iHash = e.create()),
          typeof this.iHash.update != "function")
        )
          throw new Error("expected Hash instance");
        ((this.blockLen = this.iHash.blockLen),
          (this.outputLen = this.iHash.outputLen));
        let o = this.blockLen,
          c = new Uint8Array(o);
        c.set(n.length > o ? e.create().update(n).digest() : n);
        for (let r = 0; r < c.length; r++) c[r] ^= 54;
        (this.iHash.update(c), (this.oHash = e.create()));
        for (let r = 0; r < c.length; r++) c[r] ^= 106;
        (this.oHash.update(c), g(c));
      }
      update(e) {
        return (Z(this), this.iHash.update(e), this);
      }
      digestInto(e) {
        (Z(this), se(e, this), (this.finished = !0));
        let n = e.subarray(0, this.outputLen);
        (this.iHash.digestInto(n),
          this.oHash.update(n),
          this.oHash.digestInto(n),
          this.destroy());
      }
      digest() {
        let e = new Uint8Array(this.oHash.outputLen);
        return (this.digestInto(e), e);
      }
      _cloneInto(e) {
        e ||= Object.create(Object.getPrototypeOf(this), {});
        let {
          oHash: n,
          iHash: o,
          finished: c,
          destroyed: r,
          blockLen: d,
          outputLen: a,
          canXOF: s,
        } = this;
        return (
          (e = e),
          (e.finished = c),
          (e.destroyed = r),
          (e.blockLen = d),
          (e.outputLen = a),
          (e.canXOF = s),
          (e.oHash = n._cloneInto(e.oHash)),
          (e.iHash = o._cloneInto(e.iHash)),
          e
        );
      }
      clone() {
        return this._cloneInto();
      }
      destroy() {
        ((this.destroyed = !0), this.oHash.destroy(), this.iHash.destroy());
      }
    },
    Se = (() => {
      let t = (e, n, o) => new de(e, n).update(o).digest();
      return ((t.create = (e, n) => new de(e, n)), t);
    })();
  function Ge(t, e, n, o) {
    re(t);
    let c = ne({ dkLen: 32, asyncTick: 10 }, o),
      { c: r, dkLen: d, asyncTick: a } = c;
    if ((m(r, "c"), m(d, "dkLen"), m(a, "asyncTick"), r < 1))
      throw new Error('"c" (iterations) must be >= 1');
    if (d < 1) throw new Error('"dkLen" must be >= 1');
    if (d > (2 ** 32 - 1) * t.outputLen)
      throw new Error("derived key too long");
    let s = xe(e, "password");
    try {
      let l = xe(n, "salt");
      try {
        let u = new Uint8Array(d),
          { iHash: f, oHash: b, outputLen: h } = Se.create(t, s),
          p = new Uint8Array(h),
          y = Pe(f, b, l, p);
        return { c: r, dkLen: d, asyncTick: a, DK: u, outputLen: h, eng: y };
      } finally {
        typeof n == "string" && g(l);
      }
    } finally {
      typeof e == "string" && g(s);
    }
  }
  function Pe(t, e, n, o) {
    let c = new Uint8Array(4),
      r = ee(c),
      d = t._cloneInto().update(n),
      a = e._cloneInto(),
      s = t._cloneInto,
      l = e._cloneInto;
    return {
      u1: (u, f) => {
        (r.setInt32(0, u, !1),
          d._cloneInto(a).update(c).digestInto(o),
          e._cloneInto(a).update(o).digestInto(o),
          f.set(o.subarray(0, f.length)));
      },
      rounds: (u, f) => {
        for (let b = 1; b < u; b++) {
          (s.call(t, a).update(o).digestInto(o),
            l.call(e, a).update(o).digestInto(o));
          for (let h = 0; h < f.length; h++) f[h] ^= o[h];
        }
      },
      output: (u) => (
        t.destroy(),
        e.destroy(),
        d.destroy(),
        a.destroy(),
        g(o),
        u
      ),
    };
  }
  function be(t, e, n, o) {
    let { c, dkLen: r, DK: d, outputLen: a, eng: s } = Ge(t, e, n, o);
    for (let l = 1, u = 0; u < r; l++, u += a) {
      let f = d.subarray(u, u + a);
      (s.u1(l, f), s.rounds(c, f));
    }
    return s.output(d);
  }
  var ze = (t) => (t / 2 ** 32) | 0,
    We = (t) => t >>> 0;
  function ve(t, e, n, o) {
    let c = ze(n),
      r = We(n);
    (t.setUint32(e, o ? r : c, o), t.setUint32(e + 4, o ? c : r, o));
  }
  function Be(t, e, n) {
    return (t & e) ^ (~t & n);
  }
  function Ce(t, e, n) {
    return (t & e) ^ (t & n) ^ (e & n);
  }
  var fe = class {
      blockLen;
      outputLen;
      canXOF = !1;
      padOffset;
      isLE;
      buffer;
      view;
      finished = !1;
      length = 0;
      pos = 0;
      destroyed = !1;
      constructor(e, n, o, c) {
        ((this.blockLen = e),
          (this.outputLen = n),
          (this.padOffset = o),
          (this.isLE = c),
          (this.buffer = new Uint8Array(e)),
          (this.view = ee(this.buffer)));
      }
      update(e) {
        (Z(this), Y(e));
        let { view: n, buffer: o, blockLen: c } = this,
          r = e.length,
          d = !1;
        for (let a = 0; a < r;) {
          let s = Math.min(c - this.pos, r - a);
          if (s === c) {
            let l = ee(e);
            for (; c <= r - a; a += c) this.process(l, a);
            d = !0;
            continue;
          }
          (o.set(a === 0 && s === r ? e : e.subarray(a, a + s), this.pos),
            (this.pos += s),
            (a += s),
            this.pos === c && (this.process(n, 0), (this.pos = 0), (d = !0)));
        }
        return ((this.length += e.length), d && this.roundClean(), this);
      }
      digestInto(e) {
        (Z(this), se(e, this), (this.finished = !0));
        let { buffer: n, view: o, blockLen: c, isLE: r } = this,
          { pos: d } = this;
        ((n[d++] = 128),
          n.fill(0, d),
          this.padOffset > c - d && (this.process(o, 0), n.fill(0)),
          ve(o, c - 8, this.length * 8, r),
          this.process(o, 0),
          this.roundClean());
        let a = e === n ? o : ee(e),
          s = this.outputLen,
          l = s / 4,
          u = this.get();
        if (s % 4 || l > u.length) throw new Error("invalid outputLen");
        for (let f = 0; f < l; f++) a.setUint32(4 * f, u[f], r);
      }
      digest() {
        let { buffer: e, outputLen: n } = this;
        this.digestInto(e);
        let o = e.slice(0, n);
        return (this.destroy(), o);
      }
      _cloneIntoMeta(e) {
        let { buffer: n, length: o, finished: c, destroyed: r, pos: d } = this;
        return (
          (e.destroyed = r),
          (e.finished = c),
          (e.length = o),
          (e.pos = d),
          d && e.buffer.set(n),
          e
        );
      }
      clone() {
        return this._cloneInto();
      }
    },
    Ue = Uint32Array.from([
      1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924,
      528734635, 1541459225,
    ]);
  var Xe = Uint32Array.from([
      1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993,
      2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987,
      1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774,
      264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986,
      2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711,
      113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291,
      1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411,
      3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344,
      430227734, 506948616, 659060556, 883997877, 958139571, 1322822218,
      1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424,
      2428436474, 2756734187, 3204031479, 3329325298,
    ]),
    O = new Uint32Array(64),
    pe = class extends fe {
      A = 0;
      B = 0;
      C = 0;
      D = 0;
      E = 0;
      F = 0;
      G = 0;
      H = 0;
      constructor(e, n) {
        (super(64, e, 8, !1),
          (this.A = n[0] | 0),
          (this.B = n[1] | 0),
          (this.C = n[2] | 0),
          (this.D = n[3] | 0),
          (this.E = n[4] | 0),
          (this.F = n[5] | 0),
          (this.G = n[6] | 0),
          (this.H = n[7] | 0));
      }
      get() {
        let { A: e, B: n, C: o, D: c, E: r, F: d, G: a, H: s } = this;
        return [e, n, o, c, r, d, a, s];
      }
      set(e, n, o, c, r, d, a, s) {
        ((this.A = e | 0),
          (this.B = n | 0),
          (this.C = o | 0),
          (this.D = c | 0),
          (this.E = r | 0),
          (this.F = d | 0),
          (this.G = a | 0),
          (this.H = s | 0));
      }
      _cloneInto(e) {
        return (
          (e ||= new this.constructor()).set(...this.get()),
          this._cloneIntoMeta(e)
        );
      }
      process(e, n) {
        for (let f = 0; f < 16; f++, n += 4) O[f] = e.getUint32(n, !1);
        for (let f = 16; f < 64; f++) {
          let b = O[f - 15],
            h = O[f - 2],
            p = S(b, 7) ^ S(b, 18) ^ (b >>> 3),
            y = S(h, 17) ^ S(h, 19) ^ (h >>> 10);
          O[f] = (y + O[f - 7] + p + O[f - 16]) | 0;
        }
        let { A: o, B: c, C: r, D: d, E: a, F: s, G: l, H: u } = this;
        for (let f = 0; f < 64; f++) {
          let b = S(a, 6) ^ S(a, 11) ^ S(a, 25),
            h = (u + b + Be(a, s, l) + Xe[f] + O[f]) | 0,
            y = ((S(o, 2) ^ S(o, 13) ^ S(o, 22)) + Ce(o, c, r)) | 0;
          ((u = l),
            (l = s),
            (s = a),
            (a = (d + h) | 0),
            (d = r),
            (r = c),
            (c = o),
            (o = (h + y) | 0));
        }
        ((o = (o + this.A) | 0),
          (c = (c + this.B) | 0),
          (r = (r + this.C) | 0),
          (d = (d + this.D) | 0),
          (a = (a + this.E) | 0),
          (s = (s + this.F) | 0),
          (l = (l + this.G) | 0),
          (u = (u + this.H) | 0),
          this.set(o, c, r, d, a, s, l, u));
      }
      roundClean() {
        g(O);
      }
      destroy() {
        ((this.destroyed = !0),
          this.set(0, 0, 0, 0, 0, 0, 0, 0),
          g(this.buffer));
      }
    },
    ye = class extends pe {
      constructor() {
        super(32, Ue);
      }
    };
  var me = He(() => new ye(), _e(1));
  function Te(t, e, n, o, c, r) {
    let d = t[e++] ^ n[o++],
      a = t[e++] ^ n[o++],
      s = t[e++] ^ n[o++],
      l = t[e++] ^ n[o++],
      u = t[e++] ^ n[o++],
      f = t[e++] ^ n[o++],
      b = t[e++] ^ n[o++],
      h = t[e++] ^ n[o++],
      p = t[e++] ^ n[o++],
      y = t[e++] ^ n[o++],
      C = t[e++] ^ n[o++],
      T = t[e++] ^ n[o++],
      A = t[e++] ^ n[o++],
      _ = t[e++] ^ n[o++],
      Q = t[e++] ^ n[o++],
      ce = t[e++] ^ n[o++],
      H = d,
      U = a,
      j = s,
      F = l,
      M = u,
      N = f,
      R = b,
      $ = h,
      K = p,
      G = y,
      P = C,
      z = T,
      W = A,
      X = _,
      q = Q,
      J = ce;
    for (let ke = 0; ke < 8; ke += 2)
      ((M ^= x((H + W) | 0, 7)),
        (K ^= x((M + H) | 0, 9)),
        (W ^= x((K + M) | 0, 13)),
        (H ^= x((W + K) | 0, 18)),
        (G ^= x((N + U) | 0, 7)),
        (X ^= x((G + N) | 0, 9)),
        (U ^= x((X + G) | 0, 13)),
        (N ^= x((U + X) | 0, 18)),
        (q ^= x((P + R) | 0, 7)),
        (j ^= x((q + P) | 0, 9)),
        (R ^= x((j + q) | 0, 13)),
        (P ^= x((R + j) | 0, 18)),
        (F ^= x((J + z) | 0, 7)),
        ($ ^= x((F + J) | 0, 9)),
        (z ^= x(($ + F) | 0, 13)),
        (J ^= x((z + $) | 0, 18)),
        (U ^= x((H + F) | 0, 7)),
        (j ^= x((U + H) | 0, 9)),
        (F ^= x((j + U) | 0, 13)),
        (H ^= x((F + j) | 0, 18)),
        (R ^= x((N + M) | 0, 7)),
        ($ ^= x((R + N) | 0, 9)),
        (M ^= x(($ + R) | 0, 13)),
        (N ^= x((M + $) | 0, 18)),
        (z ^= x((P + G) | 0, 7)),
        (K ^= x((z + P) | 0, 9)),
        (G ^= x((K + z) | 0, 13)),
        (P ^= x((G + K) | 0, 18)),
        (W ^= x((J + q) | 0, 7)),
        (X ^= x((W + J) | 0, 9)),
        (q ^= x((X + W) | 0, 13)),
        (J ^= x((q + X) | 0, 18)));
    ((c[r++] = (d + H) | 0),
      (c[r++] = (a + U) | 0),
      (c[r++] = (s + j) | 0),
      (c[r++] = (l + F) | 0),
      (c[r++] = (u + M) | 0),
      (c[r++] = (f + N) | 0),
      (c[r++] = (b + R) | 0),
      (c[r++] = (h + $) | 0),
      (c[r++] = (p + K) | 0),
      (c[r++] = (y + G) | 0),
      (c[r++] = (C + P) | 0),
      (c[r++] = (T + z) | 0),
      (c[r++] = (A + W) | 0),
      (c[r++] = (_ + X) | 0),
      (c[r++] = (Q + q) | 0),
      (c[r++] = (ce + J) | 0));
  }
  function we(t, e, n, o, c) {
    let r = o + 0,
      d = o + 16 * c;
    for (let a = 0; a < 16; a++) n[d + a] = t[e + (2 * c - 1) * 16 + a];
    for (let a = 0; a < c; a++, r += 16, e += 16)
      (Te(n, d, t, e, n, r), a > 0 && (d += 16), Te(n, r, t, (e += 16), n, d));
  }
  var qe = 1024 * (2 ** 20 + 1 + 1);
  function Je(t, e, n) {
    let o = ne({ dkLen: 32, asyncTick: 10, maxmem: qe }, n),
      { N: c, r, p: d, dkLen: a, asyncTick: s, maxmem: l, onProgress: u } = o;
    if (
      (m(c, "N"),
      m(r, "r"),
      m(d, "p"),
      m(a, "dkLen"),
      m(s, "asyncTick"),
      m(l, "maxmem"),
      u !== void 0 && typeof u != "function")
    )
      throw new Error('"onProgress" must be a function');
    if (r < 1) throw new Error('"r" expected integer >= 1');
    let f = 128 * r,
      b = f / 4,
      h = Math.pow(2, 32);
    if (c <= 1 || (c & (c - 1)) !== 0 || c > h)
      throw new Error('"N" expected a power of 2, and 2^1 <= N <= 2^32');
    if (d < 1 || d > ((h - 1) * 32) / f)
      throw new Error('"p" expected integer 1..((2^32 - 1) * 32) / (128 * r)');
    if (a < 1 || a > (h - 1) * 32)
      throw new Error('"dkLen" expected integer 1..(2^32 - 1) * 32');
    let p = f * (c + d + 1);
    if (p > l)
      throw new Error(
        '"maxmem" limit was hit: memUsed(128*r*(N+p+1))=' + p + ", maxmem=" + l,
      );
    let y = be(me, t, e, { c: 1, dkLen: f * d }),
      C = ie(y),
      T = ie(new Uint8Array(f * c)),
      A = ie(new Uint8Array(f)),
      _ = () => {};
    if (u) {
      let Q = 2 * c * d,
        ce = Math.max(Math.floor(Q / 1e4), 1),
        H = 0;
      _ = () => {
        if ((H++, u && (!(H % ce) || H === Q)))
          try {
            u(H / Q);
          } catch (U) {
            throw (g(y, T, A), U);
          }
      };
    }
    return {
      N: c,
      r,
      p: d,
      dkLen: a,
      blockSize32: b,
      V: T,
      B32: C,
      B: y,
      tmp: A,
      blockMixCb: _,
      asyncTick: s,
    };
  }
  function Ye(t, e, n, o, c) {
    let r = be(me, t, n, { c: 1, dkLen: e });
    return (g(n, o, c), r);
  }
  async function Oe(t, e, n) {
    let {
        N: o,
        r: c,
        p: r,
        dkLen: d,
        blockSize32: a,
        V: s,
        B32: l,
        B: u,
        tmp: f,
        blockMixCb: b,
        asyncTick: h,
      } = Je(t, e, n),
      p = () => g(u, s, f);
    he(l);
    for (let y = 0; y < r; y++) {
      let C = a * y;
      for (let A = 0; A < a; A++) s[A] = l[C + A];
      let T = 0;
      (await ae(
        o - 1,
        h,
        () => {
          (we(s, T, s, (T += a), c), b());
        },
        p,
      ),
        we(s, (o - 1) * a, l, C, c),
        b(),
        await ae(
          o,
          h,
          () => {
            let A = (l[C + a - 16] & (o - 1)) >>> 0;
            for (let _ = 0; _ < a; _++) f[_] = l[C + _] ^ s[A * a + _];
            (we(f, 0, l, C, c), b());
          },
          p,
        ));
    }
    return (he(l), Ye(t, d, u, s, f));
  }
  var i = (t) => document.getElementById(t),
    oe = "",
    v = {},
    w = "users",
    I = 0,
    V = [],
    k = new Set(),
    D = (t) => {
      i("status").textContent = t;
    };
  async function L(t, e) {
    let n = await fetch("/admin/api/" + t, {
        method: e ? "POST" : "GET",
        credentials: "same-origin",
        headers: e
          ? { "Content-Type": "application/json", "X-CSRF-Token": oe }
          : {},
        ...(e ? { body: JSON.stringify(e) } : {}),
      }),
      o = await n.json();
    if (!n.ok)
      throw (
        n.status === 401 &&
          ((V = []),
          (i("batchKeys").value = ""),
          (i("batchOutput").hidden = !0),
          (oe = ""),
          (i("dashboard").hidden = !0),
          (i("login").hidden = !1),
          (i("logout").hidden = !0)),
        (i("newKey").value = ""),
        (i("keyBox").hidden = !0),
        Error(o.reason || "Request failed")
      );
    return o;
  }
  function E(t) {
    return async (e) => {
      e?.preventDefault();
      try {
        (D(""), await t());
      } catch (n) {
        D(n.message);
      }
    };
  }
  async function B() {
    if (
      (k.clear(),
      (v = await L(
        `overview?offset=${I}&user=${encodeURIComponent(i("filter").value.trim())}`,
      )),
      ["community", "batches"].includes(w))
    ) {
      let e = await L("community");
      ((v.community = e.profiles), (v.batches = e.batches));
    }
    ((i("version").value = v.minimumVersion),
      (i("previous").disabled = I === 0),
      le());
    let t = i("metrics");
    t.replaceChildren();
    for (let [e, n] of [
      ["Users loaded", v.users.length],
      [
        "Active licences loaded",
        v.licences.filter((o) => o.status === "active").length,
      ],
      ["Unresolved flags loaded", v.flags.filter((o) => !o.resolved_at).length],
    ]) {
      let o = document.createElement("article"),
        c = document.createElement("b"),
        r = document.createElement("span");
      ((c.textContent = n), (r.textContent = e), o.append(c, r), t.append(o));
    }
  }
  async function ge(t, e, n = {}) {
    (await L("action", { action: t, id: e, ...n }), await B(), D("Saved."));
  }
  function te(t, e) {
    let n = document.createElement("button");
    return ((n.textContent = t), (n.onclick = E(e)), n);
  }
  function le() {
    let t = i("tabs");
    t.replaceChildren();
    for (let s of [
      "users",
      "licences",
      "devices",
      "sessions",
      "flags",
      "audit",
      "community",
      "batches",
    ]) {
      let l = te(s, async () => {
        if ((k.clear(), (w = s), ["community", "batches"].includes(s))) {
          let u = await L("community");
          ((v.community = u.profiles), (v.batches = u.batches));
        }
        le();
      });
      (l.setAttribute("aria-current", String(w === s)), t.append(l));
    }
    let e = i("records");
    (e.replaceChildren(),
      (i("selectedCount").textContent = k.size + " selected"),
      (i("bulkApply").disabled = w !== "licences" || !k.size));
    let n = i("tableSearch").value.trim().toLowerCase(),
      o = (v[w] || []).filter(
        (s) =>
          !n ||
          Object.values(s).some((l) => String(l).toLowerCase().includes(n)),
      );
    i("recordCount").textContent =
      o.length + " " + w + " shown" + (n ? " \xB7 filtered" : "");
    for (let s of ["bulkApply", "bulkDays", "bulkOperation", "selectedCount"])
      i(s).hidden = w !== "licences";
    if (!o.length) {
      e.textContent = n
        ? "No matching records. Try a different search."
        : "No records on this page.";
      return;
    }
    let c = document.createElement("table"),
      r = document.createElement("thead"),
      d = document.createElement("tr");
    for (let s of [
      ...(w === "licences" ? ["select"] : []),
      ...Object.keys(o[0]),
      "actions",
    ]) {
      let l = document.createElement("th");
      ((l.textContent = s.replaceAll("_", " ")), d.append(l));
    }
    (r.append(d), c.append(r));
    let a = document.createElement("tbody");
    for (let s of o) {
      let l = document.createElement("tr");
      if (w === "licences") {
        let b = document.createElement("td"),
          h = document.createElement("input");
        ((h.type = "checkbox"),
          h.setAttribute("aria-label", "Select licence " + s.licence_id),
          (h.checked = k.has(s.licence_id)),
          (h.onchange = () => {
            if (h.checked && k.size >= 10) {
              ((h.checked = !1), D("Select up to 10 licences per action."));
              return;
            }
            (h.checked ? k.add(s.licence_id) : k.delete(s.licence_id),
              (i("selectedCount").textContent = k.size + " selected"),
              (i("bulkApply").disabled = !k.size));
          }),
          b.append(h),
          l.append(b));
      }
      for (let [b, h] of Object.entries(s)) {
        let p = document.createElement("td");
        ((p.textContent =
          /(?:_at|_seen|_expires)$/.test(b) && typeof h == "number"
            ? new Date(h).toLocaleString()
            : h == null
              ? "\u2014"
              : String(h)),
          l.append(p));
      }
      let u = document.createElement("td"),
        f = (b, h, p, y) =>
          u.append(
            te(b, async () => {
              confirm(`${b}?
${p}`) && (await ge(h, p, y));
            }),
          );
      (w === "users" &&
        (u.append(
          te(
            "View licences",
            () => (
              (i("filter").value = s.discord_id),
              (i("tableSearch").value = ""),
              (I = 0),
              (w = "licences"),
              B()
            ),
          ),
        ),
        f(
          s.status === "active" ? "Disable account" : "Enable account",
          s.status === "active" ? "disableAccount" : "enableAccount",
          s.discord_id,
        ),
        f("Revoke all sessions", "revokeUserSessions", s.discord_id),
        u.append(
          te(
            "History",
            () => (
              (i("filter").value = s.discord_id),
              (I = 0),
              (w = "audit"),
              B()
            ),
          ),
        )),
        w === "licences" &&
          (f("Revoke licence", "revoke", s.licence_id),
          f("Disable licence", "disableLicence", s.licence_id),
          f("Reset devices", "resetDevices", s.licence_id),
          f("Revoke sessions", "revokeLicenceSessions", s.licence_id),
          s.licence_type !== "lifetime" &&
            u.append(
              te("Extend", async () => {
                let b = prompt("Days to add (1\u20133650)");
                b !== null &&
                  (await ge("extend", s.licence_id, { days: Number(b) }));
              }),
            )),
        w === "sessions" &&
          !s.revoked &&
          f("Revoke session", "revokeSession", s.session_id),
        w === "community" &&
          u.append(
            te(s.hidden ? "Restore profile" : "Hide profile", async () => {
              if (
                !confirm(
                  (s.hidden ? "Restore" : "Hide") + " this community profile?",
                )
              )
                return;
              await L("moderate", { id: s.id, hidden: !s.hidden });
              let b = await L("community");
              ((v.community = b.profiles), le());
            }),
          ),
        w === "flags" &&
          !s.resolved_at &&
          f("Mark resolved", "resolveFlag", String(s.id)),
        l.append(u),
        a.append(l));
    }
    (c.append(a), e.append(c));
  }
  async function Ie() {
    ((oe = (await L("session")).csrf),
      (i("login").hidden = !0),
      (i("dashboard").hidden = !1),
      (i("logout").hidden = !1),
      await B());
  }
  i("login").onsubmit = E(async () => {
    let t = i("login").querySelector("button");
    t.disabled = !0;
    let e;
    try {
      let { salt: n } = await L("challenge");
      if (!/^[a-f0-9]{32}$/.test(n)) throw Error("Invalid server response");
      (D("Checking password\u2026"),
        (e = await Oe(
          new TextEncoder().encode(i("password").value),
          new TextEncoder().encode(n),
          {
            N: 32768,
            r: 8,
            p: 1,
            dkLen: 64,
            maxmem: 64 * 1024 * 1024,
            asyncTick: 10,
          },
        )),
        (oe = (
          await L("login", { passwordProof: Ae(e), totp: i("totp").value })
        ).csrf),
        D(""),
        await Ie());
    } finally {
      (e?.fill(0),
        (i("password").value = ""),
        (i("totp").value = ""),
        (t.disabled = !1));
    }
  });
  i("logout").onclick = E(async () => {
    ((V = []),
      (i("batchKeys").value = ""),
      (i("batchOutput").hidden = !0),
      await L("logout", {}),
      (oe = ""),
      (i("dashboard").hidden = !0),
      (i("login").hidden = !1),
      (i("logout").hidden = !0),
      (i("newKey").value = ""),
      (i("keyBox").hidden = !0));
  });
  i("create").onsubmit = E(async () => {
    let t = await L("action", {
      action: "create",
      type: i("type").value,
      discordId: i("owner").value.trim(),
      deviceLimit: Number(i("limit").value),
    });
    (await B(), (i("newKey").value = t.key), (i("keyBox").hidden = !1));
  });
  i("minimum").onsubmit = E(async () => {
    confirm("Block all older app versions?") &&
      (await ge("minimum", "policy", { version: i("version").value }));
  });
  i("reload").onclick = E(B);
  i("applyFilter").onclick = E(() => ((I = 0), B()));
  i("previous").onclick = E(() => ((I = Math.max(0, I - 100)), B()));
  i("next").onclick = E(() => ((I += 100), B()));
  i("copyKey").onclick = E(() =>
    navigator.clipboard.writeText(i("newKey").value),
  );
  i("closeKey").onclick = () => {
    ((i("newKey").value = ""), (i("keyBox").hidden = !0));
  };
  Ie().catch(() => {});
  i("tableSearch").oninput = le;
  i("batch").onsubmit = E(async () => {
    let t = i("batch").querySelector("button");
    t.disabled = !0;
    try {
      ((V = (
        await L("batch", {
          name: i("batchName").value,
          type: i("batchType").value,
          quantity: Number(i("batchCount").value),
          deviceLimit: Number(i("batchLimit").value),
        })
      ).keys),
        (i("batchKeys").value = V.map((n) => n.key).join(`
`)),
        (i("batchOutput").hidden = !1),
        await B(),
        D(
          "Batch created. Copy or download the keys before leaving this page.",
        ));
    } finally {
      t.disabled = !1;
    }
  });
  i("batchCopy").onclick = E(() =>
    navigator.clipboard.writeText(i("batchKeys").value),
  );
  i("batchClose").onclick = () => {
    ((V = []), (i("batchKeys").value = ""), (i("batchOutput").hidden = !0));
  };
  i("batchExport").onclick = () => {
    if (!V.length) return;
    let t =
        `key,type,device_limit,licence_id\r
` +
        V.map((o) => [o.key, o.type, o.deviceLimit, o.licenceId].join(","))
          .join(`\r
`),
      e = document.createElement("a"),
      n = URL.createObjectURL(
        new Blob([t], { type: "text/csv;charset=utf-8" }),
      );
    ((e.href = n),
      (e.download = "SxQ-key-batch.csv"),
      e.click(),
      setTimeout(() => URL.revokeObjectURL(n), 1e3));
  };
  i("bulkApply").onclick = E(async () => {
    if (!k.size) return;
    let t = [...k],
      e = i("bulkOperation").value,
      n = Number(i("bulkDays").value);
    if (
      !confirm(
        e.toUpperCase() +
          " " +
          t.length +
          " selected licences?" +
          (e === "extend"
            ? " Add " + n + " days."
            : " Active sessions will be revoked.") +
          `

` +
          t.join(`
`),
      )
    )
      return;
    let o = i("bulkApply");
    o.disabled = !0;
    try {
      (await L("bulk", { ids: t, operation: e, days: n }),
        await B(),
        D("Updated " + t.length + " licences."));
    } finally {
      o.disabled = !k.size;
    }
  });
})();
