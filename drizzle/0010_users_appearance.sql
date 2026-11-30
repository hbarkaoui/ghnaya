CREATE TYPE "public"."ambiance" AS ENUM('soleil', 'sidi_bou_said');--> statement-breakpoint
CREATE TYPE "public"."color_mode" AS ENUM('system', 'light', 'dark');--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "ambiance" "ambiance";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "color_mode" "color_mode";