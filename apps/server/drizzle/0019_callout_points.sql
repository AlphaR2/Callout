CREATE TABLE "coin_ledger" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "coin_ledger_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"amt" integer NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"ref" text,
	"at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coin_wallets" (
	"user_id" text PRIMARY KEY NOT NULL,
	"balance" integer DEFAULT 0 NOT NULL,
	"streak" integer DEFAULT 0 NOT NULL,
	"last_day" integer,
	"owned" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "edge_items" (
	"ref" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"sub" text,
	"line" jsonb,
	"scored" boolean NOT NULL,
	"started_at" bigint NOT NULL,
	"edge" integer,
	"lk" double precision,
	"sp" integer,
	"settled_at" bigint
);
--> statement-breakpoint
ALTER TABLE "coin_ledger" ADD CONSTRAINT "coin_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coin_wallets" ADD CONSTRAINT "coin_wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edge_items" ADD CONSTRAINT "edge_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "coin_ledger_user" ON "coin_ledger" USING btree ("user_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "coin_ledger_once" ON "coin_ledger" USING btree ("user_id","ref");--> statement-breakpoint
CREATE INDEX "coin_ledger_at" ON "coin_ledger" USING btree ("at");--> statement-breakpoint
CREATE INDEX "edge_items_user" ON "edge_items" USING btree ("user_id","settled_at");--> statement-breakpoint
CREATE INDEX "edge_items_slots" ON "edge_items" USING btree ("user_id","kind","started_at");