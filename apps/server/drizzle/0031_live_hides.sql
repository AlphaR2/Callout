CREATE TABLE "live_hides" (
	"room_id" text PRIMARY KEY NOT NULL,
	"by" text NOT NULL,
	"why" text NOT NULL,
	"at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "live_hides" ADD CONSTRAINT "live_hides_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;