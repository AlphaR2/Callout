CREATE TABLE "market_candles" (
	"sym" text NOT NULL,
	"t" bigint NOT NULL,
	"o" double precision NOT NULL,
	"h" double precision NOT NULL,
	"l" double precision NOT NULL,
	"c" double precision NOT NULL,
	CONSTRAINT "market_candles_sym_t_pk" PRIMARY KEY("sym","t")
);
