-- The first backfill left out every day NGX printed without a high and low. Fetch each stock's days again once;
-- days already stored are kept, only the missing ones are added.
UPDATE "ngx_markets" SET "history_at" = NULL;
