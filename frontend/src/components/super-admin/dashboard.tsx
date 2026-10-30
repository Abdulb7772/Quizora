"use client";

import { Formik, Form, Field } from "formik";
import { useMemo, useState } from "react";
import { showActivity } from "@/lib/toast";
import * as Yup from "yup";

export type DashboardAccount = {
  id: string;
  name: string;
  email: string;
  role: "school_admin" | "teacher" | "student";
  isActive: boolean;
  latestLoginLocation?: {
    latitude: number;
    longitude: number;
    label?: string;
    capturedAt: string;
  };
};

export type DashboardSchool = {
  id: string;
  accounts: DashboardAccount[];
};

function latestLocation(accounts: DashboardAccount[]) {
  const account = accounts
    .filter((account) => account.latestLoginLocation)
    .sort(
      (a, b) =>
        new Date(b.latestLoginLocation!.capturedAt).getTime() -
        new Date(a.latestLoginLocation!.capturedAt).getTime(),
    )[0];

  return account?.latestLoginLocation
    ? { account, location: account.latestLoginLocation }
    : undefined;
}

function locationLabel(location: DashboardAccount["latestLoginLocation"]) {
  if (!location) {
    return "No browser location recorded";
  }

  return location.label ?? "Location name unavailable";
}

type FilterValues = {
  search: string;
  role: "all" | DashboardAccount["role"];
};

const filterSchema = Yup.object({
  search: Yup.string().trim().max(80, "Search must be 80 characters or less"),
  role: Yup.mixed<FilterValues["role"]>()
    .oneOf(["all", "school_admin", "teacher", "student"])
    .required("Select a role"),
});

const inputClass =
  "box-border h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 py-0 text-sm leading-5 text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10";

function formatSchoolName(id: string) {
  if (id === "unassigned") {
    return "Accounts without a school";
  }

  return id
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function countByRole(accounts: DashboardAccount[], role: DashboardAccount["role"]) {
  return accounts.filter((account) => account.role === role).length;
}

export function SuperAdminDashboard({
  schools,
  dataNotice,
}: {
  schools: DashboardSchool[];
  dataNotice?: string;
}) {
  const [filters, setFilters] = useState<FilterValues>({
    search: "",
    role: "all",
  });

  // Keep the full school alongside the accounts that match the filter,
  // so each card's stats always describe the whole school.
  const filteredSchools = useMemo(() => {
    const search = filters.search.trim().toLowerCase();

    return schools
      .map((school) => ({
        school,
        matches: school.accounts.filter((account) => {
          const matchesRole =
            filters.role === "all" || account.role === filters.role;
          const matchesSearch =
            !search ||
            account.name.toLowerCase().includes(search) ||
            account.email.toLowerCase().includes(search);

          return matchesRole && matchesSearch;
        }),
      }))
      .filter(({ matches }) => matches.length > 0);
  }, [filters, schools]);

  const totalAccounts = schools.reduce(
    (total, school) => total + school.accounts.length,
    0,
  );
  const activeAccounts = schools.reduce(
    (total, school) =>
      total + school.accounts.filter((account) => account.isActive).length,
    0,
  );

  const stats = [
    { label: "Schools", value: schools.length, hint: "With registered users", accent: "from-cyan-400 to-blue-500" },
    { label: "Users", value: totalAccounts, hint: "Admins, teachers and students", accent: "from-indigo-400 to-violet-500" },
    { label: "Active users", value: activeAccounts, hint: "Accounts currently enabled", accent: "from-emerald-400 to-teal-500" },
  ];

  return (
    <div className="min-w-0 space-y-8">
      {/* Page header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="m-0 max-w-full break-words leading-tight text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Platform overview
          </h1>
          <p className="m-0 leading-5 mt-2 text-sm text-slate-400">
            Every school, account and access point across Quizora.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-4 py-2 text-sm font-medium text-emerald-200">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
          Monitoring active
        </div>
      </header>

      {/* 1. Find users */}
      <section
        aria-label="Find users"
        className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md sm:p-5"
      >
        <Formik<FilterValues>
          initialValues={filters}
          enableReinitialize
          validationSchema={filterSchema}
          onSubmit={(values) => {
            setFilters(values);
            showActivity("User list filtered");
          }}
        >
          {({ errors, touched, resetForm }) => (
            <Form className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_200px_auto_auto] xl:items-start">
              <div>
                <label htmlFor="search" className="sr-only">
                  Search users
                </label>
                <Field
                  id="search"
                  name="search"
                  type="search"
                  placeholder="Find users by name or email"
                  className={inputClass}
                  style={{ paddingLeft: 16, paddingRight: 16 }}
                />
                {touched.search && errors.search ? (
                  <p className="m-0 leading-5 mt-1.5 text-xs text-red-300">{errors.search}</p>
                ) : null}
              </div>
              <div>
                <label htmlFor="role" className="sr-only">
                  Role
                </label>
                <Field as="select" id="role" name="role" className={inputClass}
                  style={{ paddingLeft: 16, paddingRight: 16 }}>
                  <option value="all">All roles</option>
                  <option value="school_admin">School admins</option>
                  <option value="teacher">Teachers</option>
                  <option value="student">Students</option>
                </Field>
                {touched.role && errors.role ? (
                  <p className="m-0 leading-5 mt-1.5 text-xs text-red-300">{errors.role}</p>
                ) : null}
              </div>
              <button
                type="submit"
                className="inline-flex h-11 items-center justify-center rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110"
              >
                Apply filters
              </button>
              <button
                type="button"
                className="inline-flex h-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-5 text-sm font-semibold text-slate-200 transition hover:bg-white/10"
                onClick={() => {
                  const resetValues = { search: "", role: "all" as const };
                  resetForm({ values: resetValues });
                  setFilters(resetValues);
                  showActivity("Filters cleared");
                }}
              >
                Clear
              </button>
            </Form>
          )}
        </Formik>
      </section>

      {dataNotice ? (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300/20 bg-amber-300/10 px-5 py-4 text-sm text-amber-100"
        >
          <p className="m-0 leading-5 font-semibold">School data is unavailable</p>
          <p className="m-0 mt-1 leading-6">{dataNotice}</p>
        </div>
      ) : null}

      {/* 2. Stats */}
      <section aria-label="Platform stats" className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((stat) => (
          <article
            key={stat.label}
            className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06] px-5 pb-5 pt-6 backdrop-blur-md"
          >
            <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${stat.accent}`} />
            <p className="m-0 leading-5 text-sm text-slate-300">{stat.label}</p>
            <p className="m-0 leading-tight mt-2 text-4xl font-semibold tracking-tight text-white">
              {stat.value}
            </p>
            <p className="m-0 leading-5 mt-2 text-xs text-slate-400">{stat.hint}</p>
          </article>
        ))}
      </section>

      {/* 3. Schools */}
      <section aria-label="Registered schools">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="m-0 leading-7 text-xl font-semibold text-white">Registered schools</h2>
          <span className="text-sm text-slate-400">
            {filteredSchools.length} of {schools.length} shown
          </span>
        </div>

        {filteredSchools.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.04] px-6 py-14 text-center">
            <h3 className="m-0 leading-6 font-semibold text-white">
              {dataNotice ? "Connect MongoDB to view schools" : "No users found"}
            </h3>
            <p className="m-0 mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">
              {dataNotice
                ? "Once the database is configured, registered schools will appear here."
                : "Try a different name, email or role."}
            </p>
          </div>
        ) : (
          <div className="grid min-w-0 gap-6 lg:grid-cols-2">
            {filteredSchools.map(({ school }) => {
              const total = school.accounts.length;
              const active = school.accounts.filter((a) => a.isActive).length;
              const inactive = total - active;
              const activePct = total ? Math.round((active / total) * 100) : 0;
              const latestLogin = latestLocation(school.accounts);
              const location = latestLogin?.location;
              const teachersWithLocations = school.accounts
                .filter(
                  (account) =>
                    account.role === "teacher" && account.latestLoginLocation,
                )
                .sort(
                  (a, b) =>
                    new Date(b.latestLoginLocation!.capturedAt).getTime() -
                    new Date(a.latestLoginLocation!.capturedAt).getTime(),
                );

              const roleStats = [
                { label: "Admins", value: countByRole(school.accounts, "school_admin") },
                { label: "Teachers", value: countByRole(school.accounts, "teacher") },
                { label: "Students", value: countByRole(school.accounts, "student") },
              ];

              return (
                <article
                  key={school.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06] shadow-xl shadow-slate-950/10 backdrop-blur-md"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-4 border-b border-white/10 px-4 py-5 sm:px-6">
                    <div className="min-w-0">
                      <h3 className="m-0 leading-6 truncate text-lg font-semibold text-white">
                        {formatSchoolName(school.id)}
                      </h3>
                      <p className="m-0 leading-5 mt-1 truncate text-xs text-slate-400">
                        ID: {school.id}
                      </p>
                    </div>
                    <span className="shrink-0 inline-flex items-center rounded-full bg-cyan-300/10 px-3 py-1 text-xs leading-4 font-semibold text-cyan-200">
                      {total} {total === 1 ? "user" : "users"}
                    </span>
                  </div>

                  {/* School details */}
                  <div className="space-y-5 px-4 py-5 sm:px-6">
                    <div className="grid grid-cols-3 gap-3">
                      {roleStats.map((item) => (
                        <div
                          key={item.label}
                          className="rounded-xl border border-white/10 bg-slate-950/30 px-3 py-3"
                        >
                          <p className="m-0 leading-6 text-xl font-semibold text-white">{item.value}</p>
                          <p className="m-0 leading-5 mt-0.5 text-xs text-slate-400">{item.label}</p>
                        </div>
                      ))}
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="text-slate-300">
                          {active} active · {inactive} inactive
                        </span>
                        <span className="font-semibold text-emerald-300">{activePct}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-400"
                          style={{ width: `${activePct}%` }}
                        />
                      </div>
                    </div>

                    <div className="rounded-xl border border-cyan-300/15 bg-cyan-300/5 p-4">
                      <p className="m-0 text-xs font-medium uppercase leading-5 tracking-[0.12em] text-cyan-200/80">
                        Latest login location
                      </p>
                      {latestLogin && (
                        <div className="mt-2 flex min-w-0 items-center gap-2 text-xs leading-4 text-slate-400">
                          <span className="shrink-0">User:</span>
                          <span className="min-w-0 truncate font-medium text-slate-200">
                            {latestLogin.account.name || latestLogin.account.email}
                          </span>
                        </div>
                      )}
                      <p className="m-0 mt-2 text-sm font-semibold leading-5 text-white">
                        {locationLabel(location)}
                      </p>
                      <p className="m-0 mt-1 text-xs leading-5 text-slate-400">
                        {location
                          ? `Coordinates: ${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)} · captured ${new Intl.DateTimeFormat("en", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            }).format(new Date(location.capturedAt))}`
                          : "Users must allow location access when signing in."}
                      </p>
                      <div className="mt-4 border-t border-white/10 pt-3">
                        <p className="m-0 text-[11px] font-medium uppercase leading-4 tracking-[0.1em] text-slate-400">
                          Teacher locations
                        </p>
                        {teachersWithLocations.length > 0 ? (
                          <div className="mt-2 space-y-2">
                            {teachersWithLocations.map((teacher) => {
                              const teacherLocation = teacher.latestLoginLocation!;

                              return (
                                <div
                                  key={teacher.id}
                                  className="flex min-w-0 items-center justify-between gap-3 text-xs leading-4"
                                >
                                  <span className="min-w-0 truncate font-medium text-slate-200">
                                    {teacher.name || teacher.email}
                                  </span>
                                  <span className="shrink-0 truncate text-right text-slate-400">
                                    {locationLabel(teacherLocation)} ·{" "}
                                    {teacherLocation.latitude.toFixed(4)},{" "}
                                    {teacherLocation.longitude.toFixed(4)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="m-0 mt-1 text-xs leading-5 text-slate-500">
                            No teacher login locations recorded.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}