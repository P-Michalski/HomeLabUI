-- The dashboard grid moved from 12 to 24 columns with half-height rows.
UPDATE dashboard_widgets
SET position_x = position_x * 2,
    position_y = position_y * 2,
    width      = width * 2,
    height     = height * 2;
