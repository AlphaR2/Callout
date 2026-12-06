CREATE TABLE "coin_accounts" (
	"name" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"balance" bigint DEFAULT 0 NOT NULL,
	"at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coin_days" (
	"day" integer PRIMARY KEY NOT NULL,
	"at" bigint NOT NULL,
	"index" double precision NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coin_weeks" (
	"monday" integer PRIMARY KEY NOT NULL,
	"at" bigint NOT NULL,
	"treasury" bigint NOT NULL,
	"rewards_need" bigint NOT NULL,
	"rewards_top" bigint NOT NULL,
	"play_budget" bigint NOT NULL,
	"play_top" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "coin_ledger" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "coin_ledger" ALTER COLUMN "amt" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "coin_ledger" ADD COLUMN "from_acct" text;--> statement-breakpoint
ALTER TABLE "coin_ledger" ADD COLUMN "to_acct" text;--> statement-breakpoint
ALTER TABLE "coin_ledger" ADD COLUMN "flow" text;--> statement-breakpoint
ALTER TABLE "coin_ledger" ADD COLUMN "of" text;--> statement-breakpoint
CREATE UNIQUE INDEX "coin_ledger_sys_once" ON "coin_ledger" USING btree ("ref") WHERE "coin_ledger"."user_id" is null;--> statement-breakpoint
CREATE INDEX "coin_ledger_from" ON "coin_ledger" USING btree ("from_acct","at");--> statement-breakpoint
CREATE INDEX "coin_ledger_to" ON "coin_ledger" USING btree ("to_acct","at");