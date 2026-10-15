CREATE TABLE "ladder_leagues" (
	"id" text PRIMARY KEY NOT NULL,
	"week" integer NOT NULL,
	"band" text NOT NULL,
	"created_at" bigint NOT NULL,
	"closed_at" bigint,
	"winner" text
);
--> statement-breakpoint
CREATE TABLE "ladder_members" (
	"week" integer NOT NULL,
	"user_id" text NOT NULL,
	"league_id" text NOT NULL,
	"joined_at" bigint NOT NULL,
	CONSTRAINT "ladder_members_week_user_id_pk" PRIMARY KEY("week","user_id")
);
--> statement-breakpoint
CREATE TABLE "lesson_progress" (
	"user_id" text NOT NULL,
	"lesson" text NOT NULL,
	"at" bigint NOT NULL,
	CONSTRAINT "lesson_progress_user_id_lesson_pk" PRIMARY KEY("user_id","lesson")
);
--> statement-breakpoint
ALTER TABLE "results" ADD COLUMN "ret_pct" real;--> statement-breakpoint
ALTER TABLE "results" ADD COLUMN "dd_pct" real;--> statement-breakpoint
ALTER TABLE "results" ADD COLUMN "fills" integer;--> statement-breakpoint
ALTER TABLE "results" ADD COLUMN "wins" integer;--> statement-breakpoint
ALTER TABLE "results" ADD COLUMN "losses" integer;--> statement-breakpoint
ALTER TABLE "results" ADD COLUMN "locked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ladder_members" ADD CONSTRAINT "ladder_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ladder_members" ADD CONSTRAINT "ladder_members_league_id_ladder_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."ladder_leagues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ladder_leagues_week" ON "ladder_leagues" USING btree ("week","band");--> statement-breakpoint
CREATE INDEX "ladder_members_league" ON "ladder_members" USING btree ("league_id");