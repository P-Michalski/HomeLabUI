-- A board's icon in the navigation: a PrimeIcons name such as pi-server; NULL shows the first letter of its name.
ALTER TABLE dashboards ADD COLUMN icon VARCHAR(40);
