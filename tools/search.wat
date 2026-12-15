(module
  (memory (export "mem") 4)
  ;; pattern at 0: n * 16 bytes (dx, dy, dz, rot) i32
  ;; results at 131072: (x, y, z, mismatches) i32
  (func $rot (param $x i32) (param $y i32) (param $z i32) (param $ver i32) (result i32)
    (local $L i64) (local $s i64) (local $v i32)
    (local.set $L
      (i64.xor
        (i64.xor
          (i64.extend_i32_s (i32.mul (local.get $x) (i32.const 3129871)))
          (i64.mul (i64.extend_i32_s (local.get $z)) (i64.const 116129781)))
        (i64.extend_i32_s (local.get $y))))
    (local.set $L
      (i64.add
        (i64.mul (i64.mul (local.get $L) (local.get $L)) (i64.const 42317861))
        (i64.mul (local.get $L) (i64.const 11))))
    (if (i32.eqz (local.get $ver))
      (then
        ;; <= 1.12.2: Math.abs((int)l >> 16) % 4
        (local.set $v (i32.shr_s (i32.wrap_i64 (local.get $L)) (i32.const 16))))
      (else
        (local.set $s
          (i64.and
            (i64.xor (i64.shr_s (local.get $L) (i64.const 16)) (i64.const 0x5DEECE66D))
            (i64.const 0xFFFFFFFFFFFF)))
        (if (i32.eq (local.get $ver) (i32.const 1))
          (then
            ;; 1.13 - 1.21.1: Math.abs((int)rand.nextLong()) % 4 (second next(32))
            (local.set $v (i32.wrap_i64 (i64.shr_u
              (i64.add (i64.mul (local.get $s) (i64.const 0xBB20B4600A69)) (i64.const 0x40942DE6BA))
              (i64.const 16)))))
          (else
            ;; 1.21.2+: rand.nextInt(4) = next(31) >> 29
            (return (i32.wrap_i64 (i64.shr_u
              (i64.and (i64.add (i64.mul (local.get $s) (i64.const 0x5DEECE66D)) (i64.const 11)) (i64.const 0xFFFFFFFFFFFF))
              (i64.const 46))))))))
    (if (i32.lt_s (local.get $v) (i32.const 0)) (then (local.set $v (i32.sub (i32.const 0) (local.get $v)))))
    (i32.and (i32.rem_s (local.get $v) (i32.const 4)) (i32.const 3)))
  (func (export "rot") (param i32 i32 i32 i32) (result i32)
    (call $rot (local.get 0) (local.get 1) (local.get 2) (local.get 3)))
  (func (export "search") (param $n i32) (param $x0 i32) (param $x1 i32) (param $z0 i32) (param $z1 i32)
      (param $y0 i32) (param $y1 i32) (param $ver i32) (param $tol i32) (param $maxRes i32) (result i32)
    (local $x i32) (local $y i32) (local $z i32) (local $k i32) (local $p i32) (local $m i32) (local $cnt i32) (local $end i32)
    (local.set $end (i32.shl (local.get $n) (i32.const 4)))
    (local.set $y (local.get $y0))
    (block $yb (loop $yl
      (br_if $yb (i32.gt_s (local.get $y) (local.get $y1)))
      (local.set $z (local.get $z0))
      (block $zb (loop $zl
        (br_if $zb (i32.gt_s (local.get $z) (local.get $z1)))
        (local.set $x (local.get $x0))
        (block $xb (loop $xl
          (br_if $xb (i32.gt_s (local.get $x) (local.get $x1)))
          (local.set $m (i32.const 0))
          (local.set $p (i32.const 0))
          (block $kb (loop $kl
            (br_if $kb (i32.ge_u (local.get $p) (local.get $end)))
            (if (i32.ne
                  (call $rot
                    (i32.add (local.get $x) (i32.load (local.get $p)))
                    (i32.add (local.get $y) (i32.load offset=4 (local.get $p)))
                    (i32.add (local.get $z) (i32.load offset=8 (local.get $p)))
                    (local.get $ver))
                  (i32.load offset=12 (local.get $p)))
              (then
                (local.set $m (i32.add (local.get $m) (i32.const 1)))
                (br_if $kb (i32.gt_s (local.get $m) (local.get $tol)))))
            (local.set $p (i32.add (local.get $p) (i32.const 16)))
            (br $kl)))
          (if (i32.le_s (local.get $m) (local.get $tol))
            (then
              (if (i32.lt_s (local.get $cnt) (local.get $maxRes))
                (then
                  (local.set $k (i32.add (i32.const 131072) (i32.shl (local.get $cnt) (i32.const 4))))
                  (i32.store (local.get $k) (local.get $x))
                  (i32.store offset=4 (local.get $k) (local.get $y))
                  (i32.store offset=8 (local.get $k) (local.get $z))
                  (i32.store offset=12 (local.get $k) (local.get $m))))
              (local.set $cnt (i32.add (local.get $cnt) (i32.const 1)))))
          (local.set $x (i32.add (local.get $x) (i32.const 1)))
          (br $xl)))
        (local.set $z (i32.add (local.get $z) (i32.const 1)))
        (br $zl)))
      (local.set $y (i32.add (local.get $y) (i32.const 1)))
      (br $yl)))
    (local.get $cnt)))
