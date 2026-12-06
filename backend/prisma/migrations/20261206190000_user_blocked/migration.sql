-- Заблокований користувач не може увійти, його сеанси перестають діяти.
ALTER TABLE "users" ADD COLUMN "blocked" BOOLEAN NOT NULL DEFAULT false;
