CREATE TABLE "wallet_events" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "wallet_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"action" text NOT NULL,
	"address" text NOT NULL,
	"kind" text NOT NULL,
	"provider" text NOT NULL,
	"at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "kind" text DEFAULT 'connected' NOT NULL;--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "provider" text DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "provider_user_id" text;--> statement-breakpoint
ALTER TABLE "wallet_events" ADD CONSTRAINT "wallet_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wallet_events_user_idx" ON "wallet_events" USING btree ("user_id","at");