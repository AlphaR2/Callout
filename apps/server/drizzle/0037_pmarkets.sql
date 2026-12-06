CREATE TABLE "pmarket_positions" (
	"market_id" text NOT NULL,
	"user_id" text NOT NULL,
	"side" text NOT NULL,
	"shares" double precision NOT NULL,
	"paid" integer NOT NULL,
	"got" integer DEFAULT 0 NOT NULL,
	"fees" integer DEFAULT 0 NOT NULL,
	"ip" text,
	"payout" integer,
	CONSTRAINT "pmarket_positions_market_id_user_id_pk" PRIMARY KEY("market_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "pmarket_trades" (
	"id" text PRIMARY KEY NOT NULL,
	"market_id" text NOT NULL,
	"user_id" text NOT NULL,
	"action" text NOT NULL,
	"side" text NOT NULL,
	"shares" double precision NOT NULL,
	"coins" integer NOT NULL,
	"fee" integer NOT NULL,
	"key" text NOT NULL,
	"at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pmarkets" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"currency" text DEFAULT 'coins' NOT NULL,
	"question" text NOT NULL,
	"rule" text NOT NULL,
	"room_id" text,
	"heat" text,
	"round" integer,
	"sym" text,
	"strike" double precision,
	"seat_a" text,
	"seat_b" text,
	"status" text DEFAULT 'open' NOT NULL,
	"opened_at" bigint NOT NULL,
	"closes_at" bigint NOT NULL,
	"settles_at" bigint NOT NULL,
	"held_at" bigint,
	"x" double precision NOT NULL,
	"y" double precision NOT NULL,
	"l" double precision NOT NULL,
	"spare_yes" double precision NOT NULL,
	"spare_no" double precision NOT NULL,
	"decayed_at" bigint NOT NULL,
	"seed" integer NOT NULL,
	"pot" integer NOT NULL,
	"fees" integer DEFAULT 0 NOT NULL,
	"volume" integer DEFAULT 0 NOT NULL,
	"hist" jsonb NOT NULL,
	"resolved_at" bigint,
	"resolved_price" double precision,
	"void_why" text,
	"returned" integer,
	"twin" text
);
--> statement-breakpoint
ALTER TABLE "pmarket_positions" ADD CONSTRAINT "pmarket_positions_market_id_pmarkets_id_fk" FOREIGN KEY ("market_id") REFERENCES "public"."pmarkets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pmarket_positions" ADD CONSTRAINT "pmarket_positions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pmarket_trades" ADD CONSTRAINT "pmarket_trades_market_id_pmarkets_id_fk" FOREIGN KEY ("market_id") REFERENCES "public"."pmarkets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pmarket_trades" ADD CONSTRAINT "pmarket_trades_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pmarket_positions_user" ON "pmarket_positions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pmarket_trades_once" ON "pmarket_trades" USING btree ("user_id","key");--> statement-breakpoint
CREATE INDEX "pmarket_trades_market" ON "pmarket_trades" USING btree ("market_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "pmarkets_key" ON "pmarkets" USING btree ("key");--> statement-breakpoint
CREATE INDEX "pmarkets_status" ON "pmarkets" USING btree ("status","settles_at");--> statement-breakpoint
CREATE INDEX "pmarkets_room" ON "pmarkets" USING btree ("room_id");