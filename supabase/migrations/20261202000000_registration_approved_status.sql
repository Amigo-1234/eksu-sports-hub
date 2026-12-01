-- "Approved" for competition applications (own migration: new enum values
-- must be committed before functions can use them).
alter type public.registration_status add value if not exists 'APPROVED';
alter type public.registration_player_status add value if not exists 'APPROVED';
