-- Separate account authority (Auth, RLS, and public.profiles) from editable studio content.
create or replace function public.loam_workspace_fields_match(value jsonb, shape jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  field record;
  allowed jsonb;
  kind text := jsonb_typeof(shape);
begin
  if value is null then return false; end if;
  if kind = 'string' then return jsonb_typeof(value) = shape #>> '{}'; end if;
  if kind = 'array' then
    if jsonb_typeof(value) <> 'array' then return false; end if;
    return not exists (
      select 1 from jsonb_array_elements(value) as item
      where not public.loam_workspace_fields_match(item, shape->0)
    );
  end if;
  if jsonb_typeof(value) <> 'object' then return false; end if;
  for field in select key, entry from jsonb_each(value) as entries(key, entry)
  loop
    if lower(regexp_replace(field.key, '[^a-zA-Z0-9]', '', 'g')) in
      ('role','roles','isadmin','admin','plan','userid','ownerid','permissions','appmetadata',
       'servicerole','billing','entitlements','accountid','accesstoken','refreshtoken') then
      return false;
    end if;
    allowed := coalesce(shape->field.key, shape->'*');
    if allowed is null or not public.loam_workspace_fields_match(field.entry, allowed) then
      return false;
    end if;
  end loop;
  return true;
end $$;
revoke all on function public.loam_workspace_fields_match(jsonb,jsonb) from public, anon, authenticated;

create or replace function public.loam_validate_workspace_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  recording constant jsonb := '{"dataUrl":"string","duration":"number","recordedAt":"string"}';
  idea constant jsonb := '{
    "id":"string","title":"string","note":"string","status":"string","tags":["string"],"createdAt":"string",
    "nextStep":"string","angle":"string","transcript":"string","filmingChecklist":["string"],"reminderAt":"string",
    "updatedAt":"string","postedAt":"string","scheduledFor":"string","scheduleZone":"string","scheduledTime":"string",
    "scheduledAlerts":{"local":"string","advance":"string","due":"string"},
    "hook":"string","script":"string","duration":"string","isResurfaced":"boolean","tagCategory":"string",
    "isPinned":"boolean","isDeleted":"boolean","deletedAt":"string",
    "rhythmWork":{"days":["string"],"signatures":["string"],"stage":"number"}
  }'::jsonb || jsonb_build_object('audioRecording', recording, 'attachments', jsonb_build_object('*',
    jsonb_build_object('kind','string','recording',recording,'text','string','name','string','data','string')));
  shape constant jsonb := '{
    "version":"number","tour":"string","drafts":{"*":"string"},
    "profile":{
      "ideaOrder":"string","assistantAnimations":"boolean","studioName":"string","themeMode":"string",
      "showStreak":"boolean","name":"string","handle":"string","weeklyGoal":"number",
      "monthlyGoalLocks":{"*":"number"},"goalHistory":{"*":"number"},"topics":"string","dark":"boolean",
      "accent":"string","freezeCredits":"number","frozenWeeks":["string"],"totalFreezes":"number",
      "morningNudge":"boolean","resurfaceSeeds":"boolean","customAiName":"string"
    },
    "chat_sessions":[{
      "id":"string","title":"string","createdAt":"string","updatedAt":"string","ideaId":"string","ideaTitle":"string",
      "messages":[{"id":"string","sender":"string","text":"string","timestamp":"string",
                   "hook":"string","shotList":["string"],"isDraft":"boolean"}]
    }]
  }'::jsonb || jsonb_build_object('ideas', jsonb_build_array(idea));
  draft record;
begin
  if not public.loam_workspace_fields_match(new.payload, shape) then
    raise exception using errcode = '23514', message = 'Workspace contains unsupported fields or values';
  end if;
  for draft in select key, entry from jsonb_each_text(new.payload->'drafts') as entries(key, entry)
  loop
    if draft.key = 'ai-composer' then continue; end if;
    if draft.key !~ '^editing-draft(:[^:]+)?$' or
      not public.loam_workspace_fields_match(draft.entry::jsonb, idea) then
      raise exception using errcode = '23514', message = 'Workspace contains an unsupported draft';
    end if;
  end loop;
  return new;
end $$;
revoke all on function public.loam_validate_workspace_write() from public, anon, authenticated;

create trigger loam_validate_workspace_write before insert or update of payload
on public.loam_workspaces for each row execute function public.loam_validate_workspace_write();
