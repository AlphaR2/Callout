CREATE TABLE "venue_nonces" (
	"key" text PRIMARY KEY NOT NULL,
	"until" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "room_docs" ADD COLUMN "ver" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE INDEX "venue_nonces_until" ON "venue_nonces" USING btree ("until");