ALTER TABLE "call_clips" ADD CONSTRAINT "call_clips_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "call_clips_call" ON "call_clips" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "call_comments_user" ON "call_comments" USING btree ("user_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "calls_trade" ON "calls" USING btree ("trade_id");