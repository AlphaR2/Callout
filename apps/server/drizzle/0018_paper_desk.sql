CREATE TABLE "desk_ops" (
	"n" integer PRIMARY KEY NOT NULL,
	"at" bigint NOT NULL,
	"kind" text NOT NULL,
	"doc" json NOT NULL,
	"prev" text NOT NULL,
	"hash" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "desk_state" (
	"id" text PRIMARY KEY NOT NULL,
	"at" bigint NOT NULL,
	"op_n" integer NOT NULL,
	"hash" text NOT NULL,
	"snapshot" json NOT NULL
);
--> statement-breakpoint
CREATE TABLE "paper_trades" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"sym" text NOT NULL,
	"side" text NOT NULL,
	"lev" double precision NOT NULL,
	"margin" double precision NOT NULL,
	"qty" double precision NOT NULL,
	"entry" double precision NOT NULL,
	"meta" jsonb NOT NULL,
	"opened_at" bigint NOT NULL,
	"exit" double precision,
	"pnl" double precision,
	"why" text,
	"closed_at" bigint
);
--> statement-breakpoint
ALTER TABLE "paper_trades" ADD CONSTRAINT "paper_trades_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "paper_trades_user" ON "paper_trades" USING btree ("user_id","closed_at");