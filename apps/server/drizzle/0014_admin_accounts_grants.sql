CREATE TABLE "admin_accounts" (
	"email" text PRIMARY KEY NOT NULL,
	"role" text DEFAULT 'admin' NOT NULL,
	"passcode_hash" text,
	"invite_hash" text,
	"invite_expires_at" bigint,
	"added_by" text NOT NULL,
	"added_at" bigint NOT NULL,
	"disabled_at" bigint,
	"sessions_since" bigint DEFAULT 0 NOT NULL,
	"last_login_at" bigint
);
--> statement-breakpoint
CREATE TABLE "user_grants" (
	"user_id" text NOT NULL,
	"grant" text NOT NULL,
	"granted_by" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"at" bigint NOT NULL,
	CONSTRAINT "user_grants_user_id_grant_pk" PRIMARY KEY("user_id","grant")
);
--> statement-breakpoint
ALTER TABLE "callouts" ADD COLUMN "broadcast" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user_grants" ADD CONSTRAINT "user_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_grants_grant" ON "user_grants" USING btree ("grant","at");