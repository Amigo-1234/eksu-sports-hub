-- Publish the organisers' 2026/2027 VC Cup group draw on the existing competition.
-- This does not create registrations, fixtures, results, or qualification rules.
begin;

insert into public.faculties (name, code)
values
  ('Faculty of Physical Sciences', 'PHY'),
  ('Faculty of Life Sciences', 'LFS')
on conflict (name) do nothing;

with vc as (
  select id, sport_id
  from public.competitions
  where id = 'd3b85d22-d8f9-4dbd-ae86-6f33d18367ae'
    and short_name = 'VC Cup'
), requested(team_name, short_name, code, slug, faculty_name, kind) as (
  values
    ('Arts', 'Arts', 'ART', 'arts', 'Faculty of Arts', 'FACULTY'),
    ('Engineering', 'Engineering', 'ENG', 'engineering', 'Faculty of Engineering', 'FACULTY'),
    ('Pharmacy', 'Pharmacy', 'PHA', 'pharmacy', 'Faculty of Pharmacy', 'FACULTY'),
    ('Education', 'Education', 'EDU', 'education', 'Faculty of Education', 'FACULTY'),
    ('Social Sciences', 'Social Sciences', 'SSC', 'social-sciences', 'Faculty of Social Sciences', 'FACULTY'),
    ('Basic Medical Sciences', 'Basic Medical Sciences', 'BMS', 'basic-medical-sciences', 'Faculty of Basic Medical Sciences', 'FACULTY'),
    ('Management Sciences', 'Management Sciences', 'MNS', 'management-sciences', 'Faculty of Management Sciences', 'FACULTY'),
    ('Physical Sciences', 'Physical Sciences', 'PHY', 'physical-sciences', 'Faculty of Physical Sciences', 'FACULTY'),
    ('Law', 'Law', 'LAW', 'law', 'Faculty of Law', 'FACULTY'),
    ('Multidisciplinary Studies', 'Multidisciplinary Studies', 'MDS', 'multidisciplinary-studies', 'Faculty of Multidisciplinary Studies', 'FACULTY'),
    ('Life Sciences', 'Life Sciences', 'LFS', 'life-sciences', 'Faculty of Life Sciences', 'FACULTY'),
    ('Clinical Sciences', 'Clinical Sciences', 'CLS', 'clinical-sciences', 'Faculty of Clinical Sciences', 'FACULTY'),
    ('Agriculture', 'Agriculture', 'AGR', 'agriculture', 'Faculty of Agriculture', 'FACULTY'),
    ('Directorate of Part-Time Studies', 'Part-Time Studies', 'PTS', 'directorate-of-part-time-studies', null, 'OTHER')
), rows as (
  select vc.sport_id, r.*, f.id faculty_id
  from vc cross join requested r
  left join public.faculties f on f.name = r.faculty_name
)
insert into public.teams (sport_id, name, short_name, code, kind, category, faculty_id, slug)
select sport_id, team_name, short_name, code, kind::public.team_kind, 'MIXED'::public.competition_category, faculty_id, slug
from rows
on conflict (sport_id, name) do update
set short_name = excluded.short_name,
    code = excluded.code,
    kind = excluded.kind,
    category = excluded.category,
    faculty_id = excluded.faculty_id,
    slug = excluded.slug,
    active = true;

update public.competitions
set format = 'GROUPS_KNOCKOUT',
    description = 'The 2026/2027 Vice Chancellor Cup group-stage draw features fourteen EKSU teams across Groups A, B, C and D. Fixtures and results will be added when officially announced.'
where id = 'd3b85d22-d8f9-4dbd-ae86-6f33d18367ae';

update public.competition_stages
set name = 'Group Stage', has_table = true
where id = '151ecb71-4487-4af9-8dbf-0d7188d695e6'
  and competition_id = 'd3b85d22-d8f9-4dbd-ae86-6f33d18367ae';

insert into public.competition_groups (stage_id, name)
values
  ('151ecb71-4487-4af9-8dbf-0d7188d695e6', 'Group A'),
  ('151ecb71-4487-4af9-8dbf-0d7188d695e6', 'Group B'),
  ('151ecb71-4487-4af9-8dbf-0d7188d695e6', 'Group C'),
  ('151ecb71-4487-4af9-8dbf-0d7188d695e6', 'Group D')
on conflict (stage_id, name) do nothing;

with vc as (
  select id competition_id from public.competitions where id = 'd3b85d22-d8f9-4dbd-ae86-6f33d18367ae'
), draw(group_name, team_name, group_order, team_order) as (
  values
    ('Group A','Arts',1,1),('Group A','Engineering',1,2),('Group A','Pharmacy',1,3),('Group A','Education',1,4),
    ('Group B','Social Sciences',2,1),('Group B','Basic Medical Sciences',2,2),('Group B','Management Sciences',2,3),('Group B','Physical Sciences',2,4),
    ('Group C','Law',3,1),('Group C','Multidisciplinary Studies',3,2),('Group C','Life Sciences',3,3),
    ('Group D','Clinical Sciences',4,1),('Group D','Agriculture',4,2),('Group D','Directorate of Part-Time Studies',4,3)
), entries as (
  select vc.competition_id, s.id stage_id, g.id group_id, t.id team_id, d.group_order, d.team_order
  from vc
  join public.competition_stages s on s.competition_id = vc.competition_id and s.name = 'Group Stage'
  join draw d on true
  join public.competition_groups g on g.stage_id = s.id and g.name = d.group_name
  join public.teams t on t.sport_id = (select sport_id from public.competitions where id = vc.competition_id) and t.name = d.team_name
)
insert into public.competition_entries (competition_id, stage_id, group_id, team_id)
select competition_id, stage_id, group_id, team_id from entries
on conflict (competition_id, team_id) do update
set stage_id = excluded.stage_id, group_id = excluded.group_id;

with vc as (
  select id competition_id from public.competitions where id = 'd3b85d22-d8f9-4dbd-ae86-6f33d18367ae'
), draw(group_name, team_name, group_order, team_order) as (
  values
    ('Group A','Arts',1,1),('Group A','Engineering',1,2),('Group A','Pharmacy',1,3),('Group A','Education',1,4),
    ('Group B','Social Sciences',2,1),('Group B','Basic Medical Sciences',2,2),('Group B','Management Sciences',2,3),('Group B','Physical Sciences',2,4),
    ('Group C','Law',3,1),('Group C','Multidisciplinary Studies',3,2),('Group C','Life Sciences',3,3),
    ('Group D','Clinical Sciences',4,1),('Group D','Agriculture',4,2),('Group D','Directorate of Part-Time Studies',4,3)
)
insert into public.standings (competition_id, group_id, team_id, played, wins, draws, losses, goals_for, goals_against, goal_difference, points, rank)
select vc.competition_id, g.id, t.id, 0, 0, 0, 0, 0, 0, 0, 0, d.team_order
from vc join draw d on true
join public.competition_stages s on s.competition_id = vc.competition_id and s.name = 'Group Stage'
join public.competition_groups g on g.stage_id = s.id and g.name = d.group_name
join public.teams t on t.name = d.team_name and t.sport_id = (select sport_id from public.competitions where id = vc.competition_id)
where not exists (
  select 1 from public.standings st
  where st.competition_id = vc.competition_id and st.group_id = g.id and st.team_id = t.id
);

commit;
