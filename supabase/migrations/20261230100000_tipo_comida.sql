-- 020 / T1: tipo de producto "comida" (empanadas, picadas). Va solo en esta migración:
-- Postgres no deja usar un valor nuevo de un enum en la misma transacción que lo agrega.
alter type public.tipo_producto add value if not exists 'comida';
