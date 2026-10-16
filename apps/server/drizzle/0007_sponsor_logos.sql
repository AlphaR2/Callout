CREATE TABLE "logos" (
	"id" text PRIMARY KEY NOT NULL,
	"owner" text,
	"data" "bytea" NOT NULL,
	"type" text DEFAULT 'image/png' NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "logos" ADD CONSTRAINT "logos_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;