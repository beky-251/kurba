-- Initial KURBA provider catalog.
-- These records represent catalog availability only.
-- They do not establish API access or payment verification capability.

INSERT INTO "providers" (
    "id",
    "code",
    "name",
    "description",
    "country_code",
    "is_active",
    "created_at",
    "updated_at"
)
VALUES
(
    gen_random_uuid(),
    'CBE',
    'Commercial Bank of Ethiopia',
    'Provider catalog entry for Ethiopia. Automated verification integration is not configured.',
    'ET',
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
),
(
    gen_random_uuid(),
    'TELEBIRR',
    'telebirr',
    'Provider catalog entry for Ethiopia. Automated verification integration is not configured.',
    'ET',
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
)
ON CONFLICT ("code") DO NOTHING;