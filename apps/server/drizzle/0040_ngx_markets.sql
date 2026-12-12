CREATE TABLE "ngx_markets" (
	"sym" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"board" text,
	"sector" text,
	"dec" integer NOT NULL,
	"open" boolean DEFAULT true NOT NULL,
	"rank" integer DEFAULT 0 NOT NULL,
	"price" double precision,
	"mcap" double precision,
	"volume" double precision,
	"trade_date" text,
	"refreshed_at" bigint NOT NULL
);
