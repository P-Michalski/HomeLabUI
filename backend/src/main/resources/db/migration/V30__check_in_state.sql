-- What the check-in keeps besides the dog: achievements whose unlock was shown, the room, the bowls, and a flag
-- that unlocks every reward (set for the default administrator, to try everything out).
CREATE TABLE check_in_state
(
    user_id     UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    seen        JSONB                    NOT NULL DEFAULT '[]',
    room        JSONB,
    food_level  DOUBLE PRECISION         NOT NULL DEFAULT 1,
    food_at     TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    water_level DOUBLE PRECISION         NOT NULL DEFAULT 1,
    water_at    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    unlock_all  BOOLEAN                  NOT NULL DEFAULT FALSE
);

-- Seen unlocks used to be kept inside the dog's settings.
INSERT INTO check_in_state (user_id, seen)
SELECT user_id, COALESCE(config -> 'seen', '[]'::jsonb)
FROM check_in_companions;

UPDATE check_in_companions SET config = config - 'seen';
