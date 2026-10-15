CREATE TABLE "ratings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"mu" real NOT NULL,
	"sigma" real NOT NULL,
	"rated" integer DEFAULT 0 NOT NULL,
	"contests" integer DEFAULT 0 NOT NULL,
	"wins" integer DEFAULT 0 NOT NULL,
	"podiums" integer DEFAULT 0 NOT NULL,
	"last_at" bigint,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "results" (
	"room_id" text NOT NULL,
	"user_id" text NOT NULL,
	"seat" text NOT NULL,
	"room_name" text NOT NULL,
	"at" bigint NOT NULL,
	"mode" text DEFAULT 'hosted' NOT NULL,
	"finish" integer NOT NULL,
	"players" integer NOT NULL,
	"stage" text DEFAULT 'heat' NOT NULL,
	"net" real DEFAULT 0 NOT NULL,
	"open_pct" real,
	"dq" boolean DEFAULT false NOT NULL,
	"flag" text,
	"voided_at" bigint,
	"voided_by" text,
	"void_why" text,
	CONSTRAINT "results_room_id_user_id_pk" PRIMARY KEY("room_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "score_events" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "score_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"at" bigint NOT NULL,
	"user_id" text NOT NULL,
	"room_id" text,
	"kind" text NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "season_points" (
	"season" integer NOT NULL,
	"user_id" text NOT NULL,
	"points" real DEFAULT 0 NOT NULL,
	"contests" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "season_points_season_user_id_pk" PRIMARY KEY("season","user_id")
);
--> statement-breakpoint
CREATE TABLE "seasons" (
	"id" integer PRIMARY KEY NOT NULL,
	"starts_at" bigint NOT NULL,
	"ends_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_badges" (
	"user_id" text NOT NULL,
	"badge" text NOT NULL,
	"source" text DEFAULT 'score' NOT NULL,
	"room_id" text,
	"at" bigint NOT NULL,
	CONSTRAINT "user_badges_user_id_badge_pk" PRIMARY KEY("user_id","badge")
);
--> statement-breakpoint
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "results" ADD CONSTRAINT "results_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "results" ADD CONSTRAINT "results_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_points" ADD CONSTRAINT "season_points_season_seasons_id_fk" FOREIGN KEY ("season") REFERENCES "public"."seasons"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_points" ADD CONSTRAINT "season_points_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "results_user" ON "results" USING btree ("user_id","at");--> statement-breakpoint
CREATE INDEX "results_at" ON "results" USING btree ("at","room_id");--> statement-breakpoint
CREATE INDEX "score_events_user" ON "score_events" USING btree ("user_id","at");--> statement-breakpoint
CREATE INDEX "score_events_room" ON "score_events" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "season_points_rank" ON "season_points" USING btree ("season","points");