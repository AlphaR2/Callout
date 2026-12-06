CREATE TABLE "pm_chain_markets" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"cluster" text NOT NULL,
	"question" text NOT NULL,
	"rule" text NOT NULL,
	"sym" text NOT NULL,
	"strike" double precision,
	"call_id" text,
	"twin" text NOT NULL,
	"opened_by" text,
	"why" text,
	"analyst_id" text,
	"market_no" bigint NOT NULL,
	"address" text NOT NULL,
	"status" text NOT NULL,
	"decided" text,
	"opened_at" bigint NOT NULL,
	"closes_at" bigint NOT NULL,
	"settles_at" bigint NOT NULL,
	"seed" bigint NOT NULL,
	"yes" double precision NOT NULL,
	"pot" bigint,
	"read_at" bigint,
	"hist" jsonb NOT NULL,
	"create_tx" text,
	"resolve_tx" text,
	"resolved_at" bigint,
	"recovered_at" bigint,
	"tries" integer DEFAULT 0 NOT NULL,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "pm_chain_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"market_id" text NOT NULL,
	"wallet" text NOT NULL,
	"action" text NOT NULL,
	"side" text,
	"amount" bigint NOT NULL,
	"min_out" bigint NOT NULL,
	"tx" text NOT NULL,
	"status" text NOT NULL,
	"signature" text,
	"error" text,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pmarkets" ADD COLUMN "call_id" text;--> statement-breakpoint
ALTER TABLE "pm_chain_orders" ADD CONSTRAINT "pm_chain_orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_chain_orders" ADD CONSTRAINT "pm_chain_orders_market_id_pm_chain_markets_id_fk" FOREIGN KEY ("market_id") REFERENCES "public"."pm_chain_markets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pm_chain_markets_key" ON "pm_chain_markets" USING btree ("key");--> statement-breakpoint
CREATE INDEX "pm_chain_markets_status" ON "pm_chain_markets" USING btree ("status","settles_at");--> statement-breakpoint
CREATE INDEX "pm_chain_orders_user" ON "pm_chain_orders" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "pm_chain_orders_market" ON "pm_chain_orders" USING btree ("market_id");