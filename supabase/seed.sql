-- Sample content for local development. It is not sent to your live project by "supabase db push".
insert into public.certificate_templates (id, name, layout) values
('00000000-0000-4000-8000-000000000001', 'Classic', '{
  "design": "classic", "accent": "#186332", "logoPath": null, "backgroundPath": null, "signaturePath": null,
  "texts": [
    {"text": "Certificate of Participation", "y": 130, "size": 34, "color": "#101613", "bold": true},
    {"text": "This certificate is presented to", "y": 190, "size": 14, "color": "#56635b", "bold": false},
    {"text": "{{name}}", "y": 245, "size": 38, "color": "#186332", "bold": true},
    {"text": "for attending the {{session_type}}", "y": 295, "size": 14, "color": "#56635b", "bold": false},
    {"text": "{{session_title}}", "y": 332, "size": 22, "color": "#101613", "bold": true},
    {"text": "held on {{date}}", "y": 364, "size": 14, "color": "#56635b", "bold": false}
  ],
  "signatoryName": "", "signatoryTitle": "Betterinu"}');

insert into public.sessions (id, type, title, slug, summary, description, speaker, status, certificate_template_id) values
('00000000-0000-4000-8000-000000000011', 'webinar', 'Welcome to GenAI', 'welcome-to-genai',
 'What generative AI can do today, and where to start.', 'A short introduction for people new to generative AI.', 'Sample speaker',
 'published', '00000000-0000-4000-8000-000000000001'),
('00000000-0000-4000-8000-000000000012', 'workshop', 'Build your first AI agent', 'build-your-first-ai-agent',
 'A hands-on session with a small task to finish afterwards.', 'Bring a laptop. We will build one small agent together.', 'Sample speaker',
 'published', '00000000-0000-4000-8000-000000000001');
insert into public.session_tags select '00000000-0000-4000-8000-000000000011', id from public.tags where slug = 'freshers';
insert into public.session_tags select '00000000-0000-4000-8000-000000000012', id from public.tags;
insert into public.schedules (session_id, starts_at, ends_at, seat_limit) values
('00000000-0000-4000-8000-000000000011', date_trunc('hour', now()) + interval '3 days', date_trunc('hour', now()) + interval '3 days 35 minutes', 95),
('00000000-0000-4000-8000-000000000012', date_trunc('hour', now()) + interval '5 days', date_trunc('hour', now()) + interval '5 days 35 minutes', 40);
