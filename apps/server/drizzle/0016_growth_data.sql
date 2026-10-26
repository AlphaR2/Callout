CREATE TABLE "active_days" (
	"user_id" text NOT NULL,
	"day" integer NOT NULL,
	CONSTRAINT "active_days_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
CREATE TABLE "site_hits" (
	"day" text NOT NULL,
	"path" text NOT NULL,
	"src" text NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	"visitors" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "site_hits_day_path_src_pk" PRIMARY KEY("day","path","src")
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "signup_source" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "invited_by" text;--> statement-breakpoint
ALTER TABLE "active_days" ADD CONSTRAINT "active_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "active_days_day" ON "active_days" USING btree ("day");--> statement-breakpoint
CREATE INDEX "callouts_created_at" ON "callouts" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "follows_at" ON "follows" USING btree ("at");--> statement-breakpoint
CREATE INDEX "rooms_created_at" ON "rooms" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "users_created_at" ON "users" USING btree ("created_at");