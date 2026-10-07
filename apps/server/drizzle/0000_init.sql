CREATE TABLE "events" (
	"room_id" text NOT NULL,
	"seq" integer NOT NULL,
	"at" bigint NOT NULL,
	"type" text NOT NULL,
	"doc" json NOT NULL,
	"hash" text NOT NULL,
	CONSTRAINT "events_room_id_seq_pk" PRIMARY KEY("room_id","seq")
);
--> statement-breakpoint
CREATE TABLE "pass_tokens" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"room_id" text NOT NULL,
	"pass_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_docs" (
	"room_id" text NOT NULL,
	"kind" text NOT NULL,
	"doc" jsonb NOT NULL,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "room_docs_room_id_kind_pk" PRIMARY KEY("room_id","kind")
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" text PRIMARY KEY NOT NULL,
	"doc" jsonb NOT NULL,
	"ver" integer DEFAULT 1 NOT NULL,
	"state" text NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pass_tokens" ADD CONSTRAINT "pass_tokens_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_docs" ADD CONSTRAINT "room_docs_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_type" ON "events" USING btree ("room_id","type");