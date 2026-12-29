-- What the screens need to draw a pizza and to show the menu in Arabic
SET lock_timeout = '5s';

ALTER TABLE products
  ADD COLUMN badge_ar VARCHAR(20),
  ADD COLUMN popular_option_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];
-- A pizza that is made in two halves, like half zaatar and half cheese
ALTER TABLE product_ingredients ADD COLUMN portion "Portion" NOT NULL DEFAULT 'WHOLE';
ALTER TABLE customization_groups ADD COLUMN allows_halves BOOLEAN NOT NULL DEFAULT false;
