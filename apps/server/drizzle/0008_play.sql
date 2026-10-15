CREATE TABLE "match_queue" (
	"user_id" text PRIMARY KEY NOT NULL,
	"size" integer NOT NULL,
	"score" integer NOT NULL,
	"joined_at" bigint NOT NULL,
	"state" text DEFAULT 'waiting' NOT NULL,
	"room_id" text,
	"host" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "streak_days" (
	"user_id" text NOT NULL,
	"day" integer NOT NULL,
	"source" text DEFAULT 'play' NOT NULL,
	CONSTRAINT "streak_days_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
CREATE TABLE "streak_mail" (
	"user_id" text NOT NULL,
	"day" integer NOT NULL,
	CONSTRAINT "streak_mail_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
ALTER TABLE "match_queue" ADD CONSTRAINT "match_queue_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_queue" ADD CONSTRAINT "match_queue_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "streak_days" ADD CONSTRAINT "streak_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "streak_mail" ADD CONSTRAINT "streak_mail_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "match_queue_state" ON "match_queue" USING btree ("state","size","joined_at");