CREATE TABLE IF NOT EXISTS daily_water (
    intake_date date PRIMARY KEY,
    ounces integer NOT NULL CHECK (ounces >= 0)
);
