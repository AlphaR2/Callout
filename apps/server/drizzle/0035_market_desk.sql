CREATE TABLE "desk_snapshots" (
	"sym" text NOT NULL,
	"t" bigint NOT NULL,
	"holders" jsonb NOT NULL,
	"traders" jsonb NOT NULL,
	CONSTRAINT "desk_snapshots_sym_t_pk" PRIMARY KEY("sym","t")
);
--> statement-breakpoint
CREATE TABLE "desk_watch" (
	"sym" text PRIMARY KEY NOT NULL,
	"viewed_at" bigint NOT NULL,
	"network" text NOT NULL,
	"token" text NOT NULL
);
