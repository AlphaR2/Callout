CREATE TABLE "prediction_markets" (
	"id" text PRIMARY KEY NOT NULL,
	"room_id" text NOT NULL,
	"key" text NOT NULL,
	"template" text NOT NULL,
	"subject" text NOT NULL,
	"other" text,
	"n" integer,
	"creator_id" text,
	"creator_wallet" text NOT NULL,
	"title" text NOT NULL,
	"question" text NOT NULL,
	"rule" text NOT NULL,
	"sources" jsonb NOT NULL,
	"market_type" text NOT NULL,
	"start_time" bigint NOT NULL,
	"end_time" bigint NOT NULL,
	"resolution_time" bigint NOT NULL,
	"state" text NOT NULL,
	"panta_create_id" text,
	"panta_id" text,
	"fee_usdc" text,
	"phase" text,
	"yes_price" text,
	"no_price" text,
	"volume_usdc" text,
	"primary_ends_at" bigint,
	"outcome" text,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"synced_at" bigint
);
--> statement-breakpoint
CREATE TABLE "prediction_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"market_id" text NOT NULL,
	"user_id" text NOT NULL,
	"wallet" text NOT NULL,
	"side" text NOT NULL,
	"amount_usdc" text NOT NULL,
	"panta_order_id" text,
	"expected_shares" text,
	"fee_usdc" text,
	"signature" text,
	"status" text NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_results" (
	"room_id" text PRIMARY KEY NOT NULL,
	"doc" jsonb NOT NULL,
	"jws" text,
	"kid" text,
	"published_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wallet_challenges" (
	"nonce" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"address" text NOT NULL,
	"message" text NOT NULL,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wallets" (
	"address" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"linked_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "prediction_markets" ADD CONSTRAINT "prediction_markets_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prediction_markets" ADD CONSTRAINT "prediction_markets_creator_id_users_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prediction_orders" ADD CONSTRAINT "prediction_orders_market_id_prediction_markets_id_fk" FOREIGN KEY ("market_id") REFERENCES "public"."prediction_markets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prediction_orders" ADD CONSTRAINT "prediction_orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_results" ADD CONSTRAINT "room_results_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_challenges" ADD CONSTRAINT "wallet_challenges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "prediction_markets_key_idx" ON "prediction_markets" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "prediction_markets_panta_idx" ON "prediction_markets" USING btree ("panta_id");--> statement-breakpoint
CREATE INDEX "prediction_markets_room_idx" ON "prediction_markets" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "prediction_orders_user_idx" ON "prediction_orders" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "wallets_user_idx" ON "wallets" USING btree ("user_id");