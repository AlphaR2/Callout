CREATE TABLE "engine_ops" (
	"room_id" text NOT NULL,
	"n" integer NOT NULL,
	"at" bigint NOT NULL,
	"kind" text NOT NULL,
	"doc" json NOT NULL,
	"prev" text NOT NULL,
	"hash" text NOT NULL,
	CONSTRAINT "engine_ops_room_id_n_pk" PRIMARY KEY("room_id","n")
);
--> statement-breakpoint
ALTER TABLE "engine_ops" ADD CONSTRAINT "engine_ops_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;