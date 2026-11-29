CREATE TABLE "callout_alerts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"text" text NOT NULL,
	"rule" jsonb NOT NULL,
	"status" text NOT NULL,
	"created_at" bigint NOT NULL,
	"fired_at" bigint,
	"fact" text
);
--> statement-breakpoint
CREATE TABLE "callout_prefs" (
	"user_id" text PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "callout_alerts" ADD CONSTRAINT "callout_alerts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "callout_prefs" ADD CONSTRAINT "callout_prefs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "callout_alerts_user" ON "callout_alerts" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "callout_alerts_status" ON "callout_alerts" USING btree ("status");