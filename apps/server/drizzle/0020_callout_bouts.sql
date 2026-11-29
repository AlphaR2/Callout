CREATE TABLE "bout_players" (
	"bout_id" text NOT NULL,
	"user_id" text NOT NULL,
	"host" boolean NOT NULL,
	"state" text NOT NULL,
	"seat" text,
	"pass_id" text,
	"ip" text,
	"staked" integer,
	"place" integer,
	"edge" integer,
	"coins" integer,
	"at" bigint NOT NULL,
	CONSTRAINT "bout_players_bout_id_user_id_pk" PRIMARY KEY("bout_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "bouts" (
	"id" text PRIMARY KEY NOT NULL,
	"host_id" text NOT NULL,
	"room_id" text NOT NULL,
	"title" text NOT NULL,
	"state" text NOT NULL,
	"solo" boolean NOT NULL,
	"open" boolean NOT NULL,
	"market" text,
	"rounds" integer NOT NULL,
	"round_min" integer NOT NULL,
	"seats" integer NOT NULL,
	"start_at" bigint NOT NULL,
	"msg" text NOT NULL,
	"stake" integer NOT NULL,
	"created_at" bigint NOT NULL,
	"settled_at" bigint
);
--> statement-breakpoint
ALTER TABLE "bout_players" ADD CONSTRAINT "bout_players_bout_id_bouts_id_fk" FOREIGN KEY ("bout_id") REFERENCES "public"."bouts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bout_players" ADD CONSTRAINT "bout_players_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bouts" ADD CONSTRAINT "bouts_host_id_users_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bout_players_user" ON "bout_players" USING btree ("user_id","at");--> statement-breakpoint
CREATE INDEX "bouts_state_start" ON "bouts" USING btree ("state","start_at");--> statement-breakpoint
CREATE INDEX "bouts_room" ON "bouts" USING btree ("room_id");