CREATE TABLE "call_clips" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"call_id" text,
	"type" text NOT NULL,
	"dur" double precision NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_comments" (
	"id" text PRIMARY KEY NOT NULL,
	"call_id" text NOT NULL,
	"user_id" text NOT NULL,
	"text" text NOT NULL,
	"at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_listens" (
	"call_id" text NOT NULL,
	"user_id" text NOT NULL,
	"at" bigint NOT NULL,
	CONSTRAINT "call_listens_call_id_user_id_pk" PRIMARY KEY("call_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "call_pool_bets" (
	"call_id" text NOT NULL,
	"user_id" text NOT NULL,
	"side" text NOT NULL,
	"amt" integer NOT NULL,
	"paid" integer,
	"ip" text,
	"at" bigint NOT NULL,
	CONSTRAINT "call_pool_bets_call_id_user_id_pk" PRIMARY KEY("call_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "calls" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"trade_id" text NOT NULL,
	"sym" text NOT NULL,
	"side" text NOT NULL,
	"tf" text NOT NULL,
	"entry" double precision NOT NULL,
	"tp" double precision NOT NULL,
	"sl" double precision NOT NULL,
	"line" jsonb NOT NULL,
	"text" text NOT NULL,
	"dur" double precision DEFAULT 0 NOT NULL,
	"status" text NOT NULL,
	"result" double precision,
	"exit" double precision,
	"edge" integer,
	"stake" integer DEFAULT 0 NOT NULL,
	"stake_paid" integer,
	"back" integer NOT NULL,
	"fade" integer NOT NULL,
	"listens" integer DEFAULT 0 NOT NULL,
	"copies" integer DEFAULT 0 NOT NULL,
	"t0" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"closed_at" bigint,
	"paid_at" bigint
);
--> statement-breakpoint
ALTER TABLE "call_clips" ADD CONSTRAINT "call_clips_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_comments" ADD CONSTRAINT "call_comments_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_comments" ADD CONSTRAINT "call_comments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_listens" ADD CONSTRAINT "call_listens_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_pool_bets" ADD CONSTRAINT "call_pool_bets_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_pool_bets" ADD CONSTRAINT "call_pool_bets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calls" ADD CONSTRAINT "calls_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "call_comments_call" ON "call_comments" USING btree ("call_id","at");--> statement-breakpoint
CREATE INDEX "calls_open" ON "calls" USING btree ("status","sym");--> statement-breakpoint
CREATE INDEX "calls_user" ON "calls" USING btree ("user_id","t0");