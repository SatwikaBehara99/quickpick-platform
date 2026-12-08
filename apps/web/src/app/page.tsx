import Link from 'next/link';

const areas = [
  {
    title: 'Customer Portal',
    href: '/customer',
    description: 'Discover nearby approved shops using geolocation, search inventory, and place pre-orders.',
  },
  {
    title: 'Merchant Portal',
    href: '/merchant',
    description: 'Manage shop inventory, confirm incoming pre-orders, and verify pickup codes.',
  },
  {
    title: 'Admin Console',
    href: '/admin',
    description: 'Review shop applications, approve or suspend merchants, and monitor platform operations.',
  },
];

export default function HomePage() {
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          MVP Workspace Initialized
        </span>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Quick Pick Platform
        </h1>
        <p className="max-w-2xl text-slate-600">
          Role-based web foundation for local-shop pre-orders and fast pickup. Select an area below
          to inspect each route group.
        </p>
      </section>

      <section className="grid gap-6 sm:grid-cols-3">
        {areas.map((area) => (
          <Link
            key={area.href}
            href={area.href}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-slate-300 hover:shadow"
          >
            <h2 className="text-lg font-semibold text-slate-900">{area.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{area.description}</p>
            <span className="mt-4 inline-block text-sm font-medium text-emerald-700">
              Open area →
            </span>
          </Link>
        ))}
      </section>
    </div>
  );
}
