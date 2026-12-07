ALTER TABLE "songs" ADD COLUMN "title_search_ar" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "songs" ADD COLUMN "title_search_latin" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "songs" ADD COLUMN "title_search_key" text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX songs_title_search_ar_trgm ON songs USING gin (title_search_ar gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX songs_title_search_latin_trgm ON songs USING gin (title_search_latin gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX songs_title_search_key_trgm ON songs USING gin (title_search_key gin_trgm_ops);
