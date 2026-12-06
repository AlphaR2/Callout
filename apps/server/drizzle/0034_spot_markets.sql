CREATE TABLE "spot_markets" (
	"sym" text PRIMARY KEY NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"tab" text NOT NULL,
	"dec" integer NOT NULL,
	"open" boolean DEFAULT true NOT NULL,
	"rank" integer DEFAULT 0 NOT NULL,
	"price" double precision,
	"mcap" double precision,
	"vol24" double precision,
	"network" text,
	"token" text,
	"pool" text,
	"history_at" bigint,
	"refreshed_at" bigint NOT NULL,
	CONSTRAINT "spot_markets_id_unique" UNIQUE("id")
);
