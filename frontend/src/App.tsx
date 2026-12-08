import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import ScheduleJobForm from "./ScheduleJobForm";
import type { SavedBooking, Technician } from "./ScheduleJobForm";

type Job = {
    id: number;
    title: string;
    site: string;
    status: string;
    technicianId?: number | null;
    scheduledStartUtc?: string | null;
    scheduledEndUtc?: string | null;
    startedAtUtc?: string | null;
    completedAtUtc?: string | null;
};

type JobListState =
    | { status: "loading" }
    | { status: "ready"; jobs: Job[] }
    | { status: "error" };

const bookingTimeFormat = new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
});

type NextJobStatus = "In Progress" | "Completed";

export default function App() {
    const [list, setList] = useState<JobListState>({ status: "loading" });
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState("");
    const [saveMessage, setSaveMessage] = useState("");
    const [technicians, setTechnicians] = useState<Technician[] | null>(null);
    const [loadError, setLoadError] = useState("");
    const [technicianFilter, setTechnicianFilter] = useState("");
    const [updatingJobId, setUpdatingJobId] = useState<number | null>(null);
    const [statusError, setStatusError] = useState("");
    const [statusMessage, setStatusMessage] = useState("");

    useEffect(() => {
        const controller = new AbortController();

        async function loadTechnicians() {
            try {
                const response = await fetch("/api/technicians", {
                    signal: controller.signal,
                });
                if (!response.ok) throw new Error("Technician request failed");
                const data: Technician[] = await response.json();
                setTechnicians(data);
            } catch {
                if (!controller.signal.aborted) {
                    setLoadError(
                        "Could not load technicians. Refresh the page to retry.",
                    );
                }
            }
        }

        void loadTechnicians();
        return () => controller.abort();
    }, []);

    useEffect(() => {
        const controller = new AbortController();

        async function loadJobs() {
            try {
                const response = await fetch("/api/jobs", {
                    signal: controller.signal,
                });
                if (!response.ok) throw new Error("Job request failed");

                const jobs: Job[] = await response.json();
                if (!controller.signal.aborted) {
                    setList({ status: "ready", jobs });
                }
            } catch {
                if (!controller.signal.aborted) {
                    setList({ status: "error" });
                }
            }
        }

        void loadJobs();
        return () => controller.abort();
    }, []);

    async function createJob(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving) return;

        const form = event.currentTarget;
        const data = new FormData(form);
        const title = String(data.get("title") ?? "").trim();
        const site = String(data.get("site") ?? "").trim();

        setSaveError("");
        setSaveMessage("");

        if (!title || !site) {
            setSaveError("Enter a job title and site.");
            return;
        }

        setSaving(true);

        try {
            const response = await fetch("/api/jobs", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title, site }),
            });

            if (response.status === 400) {
                const problem: { errors?: Record<string, string[]> } =
                    await response.json().catch(() => ({}));

                setSaveError(
                    problem.errors?.title?.[0] ??
                        problem.errors?.site?.[0] ??
                        "Check the job title and site.",
                );
                return;
            }

            if (!response.ok) throw new Error("Create job request failed");

            const job: Job = await response.json();
            setList((current) => {
                if (current.status !== "ready") return current;
                return { ...current, jobs: [...current.jobs, job] };
            });
            form.reset();
            setSaveMessage(`Job #${job.id} was created.`);
        } catch {
            setSaveError(
                "Could not confirm that the job was saved. Refresh before retrying.",
            );
        } finally {
            setSaving(false);
        }
    }

    function updateScheduledJob(jobId: number, booking: SavedBooking) {
        setList((current) => {
            if (current.status !== "ready") return current;

            return {
                ...current,
                jobs: current.jobs.map((job) =>
                    job.id === jobId
                        ? { ...job, ...booking, status: "Scheduled" }
                        : job,
                ),
            };
        });
    }

    const jobs = list.status === "ready" ? list.jobs : [];
    const visibleJobs = technicianFilter
        ? jobs
              .filter((job) => job.technicianId === Number(technicianFilter))
              .sort(
                  (first, second) =>
                      Date.parse(first.scheduledStartUtc ?? "") -
                          Date.parse(second.scheduledStartUtc ?? "") ||
                      first.id - second.id,
              )
        : jobs;

    async function updateJobStatus(jobId: number, status: NextJobStatus) {
        if (updatingJobId !== null) return;

        setUpdatingJobId(jobId);
        setStatusError("");
        setStatusMessage("");

        try {
            const response = await fetch(`/api/jobs/${jobId}/status`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status }),
            });

            if (response.status !== 204) {
                const problem: { message?: string } = await response
                    .json()
                    .catch(() => ({}));
                setStatusError(
                    problem.message ??
                        "Could not update the job. Refresh and try again.",
                );
                return;
            }

            const savedJob = await fetch(`/api/jobs/${jobId}`, {
                cache: "no-store",
            })
                .then(async (response): Promise<Job | null> => {
                    if (!response.ok) return null;
                    return response.json();
                })
                .catch(() => null);

            setList((current) => {
                if (current.status !== "ready") return current;

                return {
                    ...current,
                    jobs: current.jobs.map((job) =>
                        job.id === jobId
                            ? (savedJob ?? { ...job, status })
                            : job,
                    ),
                };
            });
            setStatusMessage(
                savedJob
                    ? `Job #${jobId} is now ${savedJob.status.toLowerCase()}.`
                    : `Job #${jobId} was updated. Refresh to see its latest timestamps.`,
            );
        } catch {
            setStatusError(
                "Could not confirm the update. Refresh the job list before retrying.",
            );
        } finally {
            setUpdatingJobId(null);
        }
    }

    return (
        <main>
            <h1>Field Service Dispatch</h1>

            {list.status === "loading" && <p role="status">Loading jobs…</p>}
            {list.status === "error" && (
                <p role="alert">
                    Could not load the jobs. Check that the API is running.
                </p>
            )}

            {list.status === "ready" && (
                <>
                    <section>
                        <h2>Create a job</h2>
                        <form onSubmit={createJob}>
                            <fieldset disabled={saving}>
                                <legend>Job details</legend>
                                <label>
                                    Job title
                                    <input
                                        name="title"
                                        required
                                        maxLength={160}
                                    />
                                </label>
                                <label>
                                    Site
                                    <input
                                        name="site"
                                        required
                                        maxLength={160}
                                    />
                                </label>
                                <button type="submit">
                                    {saving ? "Creating…" : "Create job"}
                                </button>
                            </fieldset>
                        </form>
                        {saveError && <p role="alert">{saveError}</p>}
                        {saveMessage && <p role="status">{saveMessage}</p>}
                    </section>

                    <ScheduleJobForm
                        jobs={list.jobs.filter(
                            (job) => typeof job.technicianId !== "number",
                        )}
                        onScheduled={updateScheduledJob}
                        technicians={technicians}
                        loadError={loadError}
                    />

                    <section>
                        <h2>Service jobs</h2>

                        <label>
                            Filter by technician
                            <select
                                value={technicianFilter}
                                onChange={(event) =>
                                    setTechnicianFilter(event.target.value)
                                }
                                disabled={!technicians?.length}
                                style={{
                                    marginTop: "0.5rem",
                                    marginBottom: "0.5rem",
                                }}
                            >
                                <option value="">All jobs</option>
                                {technicians?.map((technician) => (
                                    <option
                                        key={technician.id}
                                        value={technician.id}
                                    >
                                        {technician.name}
                                    </option>
                                ))}
                            </select>
                        </label>

                        {statusError && <p role="alert">{statusError}</p>}
                        <p role="status">{statusMessage}</p>

                        {visibleJobs.length === 0 ? (
                            <p>
                                {technicianFilter
                                    ? "No bookings for this technician."
                                    : "No service jobs yet."}
                            </p>
                        ) : (
                            <div
                                className="jobs-table-scroll"
                                role="region"
                                aria-label="Service jobs"
                                tabIndex={0}
                            >
                                <table>
                                    <thead>
                                        <tr>
                                            <th scope="col">Job</th>
                                            <th scope="col">Site</th>
                                            <th scope="col">Status</th>
                                            <th scope="col">Booking (UTC)</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {visibleJobs.map((job) => (
                                            <tr key={job.id}>
                                                <th scope="row">{job.title}</th>
                                                <td>{job.site}</td>
                                                <td>
                                                    <div>{job.status}</div>

                                                    {job.startedAtUtc && (
                                                        <div>
                                                            <small>
                                                                Started{" "}
                                                                {bookingTimeFormat.format(
                                                                    new Date(
                                                                        job.startedAtUtc,
                                                                    ),
                                                                )}{" "}
                                                                UTC
                                                            </small>
                                                        </div>
                                                    )}
                                                    {job.completedAtUtc && (
                                                        <div>
                                                            <small>
                                                                Finished{" "}
                                                                {bookingTimeFormat.format(
                                                                    new Date(
                                                                        job.completedAtUtc,
                                                                    ),
                                                                )}{" "}
                                                                UTC
                                                            </small>
                                                        </div>
                                                    )}

                                                    {typeof job.technicianId ===
                                                        "number" &&
                                                        job.status ===
                                                            "Scheduled" && (
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    updatingJobId !==
                                                                    null
                                                                }
                                                                onClick={() =>
                                                                    void updateJobStatus(
                                                                        job.id,
                                                                        "In Progress",
                                                                    )
                                                                }
                                                            >
                                                                {updatingJobId ===
                                                                job.id
                                                                    ? "Updating…"
                                                                    : "Start job"}
                                                            </button>
                                                        )}

                                                    {typeof job.technicianId ===
                                                        "number" &&
                                                        job.status ===
                                                            "In Progress" && (
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    updatingJobId !==
                                                                    null
                                                                }
                                                                onClick={() =>
                                                                    void updateJobStatus(
                                                                        job.id,
                                                                        "Completed",
                                                                    )
                                                                }
                                                            >
                                                                {updatingJobId ===
                                                                job.id
                                                                    ? "Updating…"
                                                                    : "Complete job"}
                                                            </button>
                                                        )}
                                                </td>
                                                <td>
                                                    {job.technicianId != null &&
                                                    job.scheduledStartUtc &&
                                                    job.scheduledEndUtc ? (
                                                        <>
                                                            <strong>
                                                                {technicians?.find(
                                                                    (
                                                                        technician,
                                                                    ) =>
                                                                        technician.id ===
                                                                        job.technicianId,
                                                                )?.name ??
                                                                    `Technician #${job.technicianId}`}
                                                            </strong>
                                                            <br />
                                                            {bookingTimeFormat.formatRange(
                                                                new Date(
                                                                    job.scheduledStartUtc,
                                                                ),
                                                                new Date(
                                                                    job.scheduledEndUtc,
                                                                ),
                                                            )}
                                                        </>
                                                    ) : (
                                                        "No booking"
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </>
            )}
        </main>
    );
}
