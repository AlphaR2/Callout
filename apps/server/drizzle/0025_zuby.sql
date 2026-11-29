CREATE TABLE "zuby_duels" (
	"trade_id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"sym" text NOT NULL,
	"tf" text NOT NULL,
	"chg" double precision NOT NULL,
	"opened_at" bigint NOT NULL,
	"decide_at" bigint NOT NULL,
	"won" boolean,
	"pnl" double precision,
	"decided_at" bigint
);
--> statement-breakpoint
CREATE TABLE "zuby_ghosts" (
	"room_id" text NOT NULL,
	"heat" text NOT NULL,
	"round" integer NOT NULL,
	"sym" text NOT NULL,
	"side" text NOT NULL,
	"entry" double precision NOT NULL,
	"sc" integer,
	"at" bigint NOT NULL,
	CONSTRAINT "zuby_ghosts_room_id_heat_round_pk" PRIMARY KEY("room_id","heat","round")
);
--> statement-breakpoint
CREATE TABLE "zuby_grades" (
	"sym" text NOT NULL,
	"tf" text NOT NULL,
	"t" bigint NOT NULL,
	"pred" double precision NOT NULL,
	"act" double precision NOT NULL,
	"hit" boolean NOT NULL,
	"graded_at" bigint NOT NULL,
	"scored" boolean DEFAULT false NOT NULL,
	"edge" integer,
	"lk" double precision,
	CONSTRAINT "zuby_grades_sym_tf_t_pk" PRIMARY KEY("sym","tf","t")
);
--> statement-breakpoint
ALTER TABLE "calls" ADD COLUMN "kr_right" boolean;--> statement-breakpoint
ALTER TABLE "zuby_duels" ADD CONSTRAINT "zuby_duels_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "zuby_duels_open" ON "zuby_duels" USING btree ("decided_at","decide_at");--> statement-breakpoint
CREATE INDEX "zuby_duels_user" ON "zuby_duels" USING btree ("user_id","decided_at");--> statement-breakpoint
CREATE INDEX "zuby_grades_at" ON "zuby_grades" USING btree ("graded_at");