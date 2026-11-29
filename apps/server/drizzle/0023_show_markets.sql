CREATE TABLE "show_bets" (
	"market_id" text NOT NULL,
	"user_id" text NOT NULL,
	"side" text NOT NULL,
	"amt" integer NOT NULL,
	"paid" integer,
	"at" bigint NOT NULL,
	CONSTRAINT "show_bets_market_id_user_id_pk" PRIMARY KEY("market_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "show_markets" (
	"id" text PRIMARY KEY NOT NULL,
	"room_id" text NOT NULL,
	"heat" text NOT NULL,
	"kind" text NOT NULL,
	"q" text NOT NULL,
	"a" text,
	"b" text,
	"sym" text,
	"strike" double precision,
	"status" text NOT NULL,
	"yes" double precision NOT NULL,
	"no" double precision NOT NULL,
	"by_user" text,
	"by_handle" text,
	"hist" jsonb NOT NULL,
	"t0" bigint NOT NULL,
	"settled_at" bigint
);
--> statement-breakpoint
ALTER TABLE "show_bets" ADD CONSTRAINT "show_bets_market_id_show_markets_id_fk" FOREIGN KEY ("market_id") REFERENCES "public"."show_markets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "show_bets" ADD CONSTRAINT "show_bets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "show_markets_room" ON "show_markets" USING btree ("room_id","status");