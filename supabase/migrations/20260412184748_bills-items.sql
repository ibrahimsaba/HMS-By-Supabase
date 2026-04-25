create table if not exists public.bill_items(
    id uuid primary key default gen_random_uuid(),

    bill_id uuid
        references public.bills(id) on delete cascade,

    item_type text,
    
    description text,

    quantity numeric(10,2) not null default 1,

    unit_price numeric(10,2) not null default 0,

    line_total numeric(10,2) not null,

    created_at timestamptz not null default now(),

    constraint chk_bill_item_quantity_positve
        check(quantity > 0),
    
    constraint chk_bill_item_unit_price_non_negative
        check(unit_price >= 0),

    constraint chk_bill_item_line_total_formula
        check(line_total = quantity * unit_price)
);

create index idx_bill_items_bill_id
on public.bill_items(bill_id);

create index idx_bill_items_item_type
on public.bill_items(item_type);

-- services table
create table public.services (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  price       numeric(10,2) not null,
  is_active   boolean default true,
  created_at  timestamptz default now()
);

-- appointments table يحتاج service_id
alter table public.appointments
  add column if not exists service_id uuid references public.services(id);