CREATE TABLE "artist_redirects" (
	"identity_key" text PRIMARY KEY NOT NULL,
	"artist_id" uuid NOT NULL,
	"old_artist_id" uuid
);
--> statement-breakpoint
ALTER TABLE "artist_redirects" ADD CONSTRAINT "artist_redirects_artist_id_artists_id_fk" FOREIGN KEY ("artist_id") REFERENCES "public"."artists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "artist_redirects_artist_idx" ON "artist_redirects" USING btree ("artist_id");--> statement-breakpoint
CREATE INDEX "artist_redirects_old_idx" ON "artist_redirects" USING btree ("old_artist_id");