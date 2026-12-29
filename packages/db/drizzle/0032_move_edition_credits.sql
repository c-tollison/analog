-- Credits on an edition, like its translator, move to its book, after the
-- people already there and main edition first.
INSERT INTO "app"."catalog_item_person" ("catalog_item_id", "person_id", "role", "position")
SELECT i."catalog_item_id", ip."person_id", ip."role",
	1000 + row_number() OVER (
		PARTITION BY i."catalog_item_id"
		ORDER BY i."main" DESC, i."created_at", i."isbn", ip."position"
	)
FROM "app"."catalog_item_isbn_person" ip
JOIN "app"."catalog_item_isbn" i ON i."isbn" = ip."isbn"
ORDER BY 1, 4
ON CONFLICT DO NOTHING;--> statement-breakpoint
DROP TABLE "app"."catalog_item_isbn_person" CASCADE;
