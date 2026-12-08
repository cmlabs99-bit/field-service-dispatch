using Microsoft.EntityFrameworkCore;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);
var connectionString = builder.Configuration.GetConnectionString("DispatchDb")
    ?? throw new InvalidOperationException("The DispatchDb connection string is missing.");

builder.Services.AddHealthChecks();
builder.Services.AddDbContext<DispatchDbContext>(
    options => options.UseNpgsql(connectionString));

var app = builder.Build();

app.MapHealthChecks("/health");

app.MapGet("/api/jobs", async (DispatchDbContext db, CancellationToken cancellationToken) =>
    await db.Jobs
        .AsNoTracking()
        .OrderBy(job => job.Id)
        .Select(job => new
        {
            job.Id,
            job.Title,
            job.Site,
            job.Status,
            job.TechnicianId,
            job.ScheduledStartUtc,
            job.ScheduledEndUtc,
            job.StartedAtUtc,
            job.CompletedAtUtc
        })
        .ToListAsync(cancellationToken));


app.MapGet("/api/jobs/{id:int}", async Task<IResult> (
    int id, DispatchDbContext db, CancellationToken cancellationToken) =>
{
    var job = await db.Jobs
        .AsNoTracking()
        .Where(job => job.Id == id)
        .Select(job => new
        {
            job.Id,
            job.Title,
            job.Site,
            job.Status,
            job.TechnicianId,
            job.ScheduledStartUtc,
            job.ScheduledEndUtc,
            job.StartedAtUtc,
            job.CompletedAtUtc
        })
        .SingleOrDefaultAsync(cancellationToken);

    return job is null ? Results.NotFound() : Results.Ok(job);
});

app.MapPost("/api/jobs", async Task<IResult> (
    CreateJobRequest request, DispatchDbContext db, CancellationToken cancellationToken) =>
{
    var title = request.Title?.Trim() ?? "";
    var site = request.Site?.Trim() ?? "";
    var errors = new Dictionary<string, string[]>();

    if (title.Length is < 1 or > 160)
        errors["title"] = ["Enter a job title of 1 to 160 characters."];

    if (site.Length is < 1 or > 160)
        errors["site"] = ["Enter a site name of 1 to 160 characters."];

    if (errors.Count > 0)
        return Results.ValidationProblem(errors);

    var job = new ServiceJob
    {
        Title = title,
        Site = site,
        Status = "Unscheduled"
    };

    db.Jobs.Add(job);
    await db.SaveChangesAsync(cancellationToken);

    return Results.Created(
        $"/api/jobs/{job.Id}",
        new { job.Id, job.Title, job.Site, job.Status });
});

app.MapGet("/api/technicians", async (
    DispatchDbContext db, CancellationToken cancellationToken) =>
    await db.Technicians
        .AsNoTracking()
        .OrderBy(technician => technician.Name)
        .ThenBy(technician => technician.Id)
        .Select(technician => new { technician.Id, technician.Name })
        .ToListAsync(cancellationToken));

app.MapPost("/api/jobs/{id:int}/schedule", async Task<IResult> (
    int id,
    ScheduleJobRequest request,
    DispatchDbContext db,
    CancellationToken cancellationToken) =>
{
    if (request.TechnicianId is not int technicianId || technicianId <= 0)
    {
        return Results.BadRequest(new { message = "Select a technician." });
    }

    if (request.StartUtc is not DateTime start ||
        request.EndUtc is not DateTime end ||
        start.Kind != DateTimeKind.Utc ||
        end.Kind != DateTimeKind.Utc)
    {
        return Results.BadRequest(new
        {
            message = "Send both times in UTC with a trailing Z."
        });
    }

    if (end <= start || start.Ticks % 10 != 0 || end.Ticks % 10 != 0)
    {
        return Results.BadRequest(new
        {
            message = "End must be after start. Use at most six fractional digits."
        });
    }

    if (!await db.Technicians.AnyAsync(
        technician => technician.Id == technicianId, cancellationToken))
    {
        return Results.BadRequest(new { message = "Technician does not exist." });
    }

    try
    {
        var updated = await db.Jobs
            .Where(job => job.Id == id && job.TechnicianId == null)
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(job => job.TechnicianId, (int?)technicianId)
                .SetProperty(job => job.ScheduledStartUtc, (DateTime?)start)
                .SetProperty(job => job.ScheduledEndUtc, (DateTime?)end)
                .SetProperty(job => job.Status, "Scheduled"),
                cancellationToken);

        if (updated == 1)
        {
            return Results.NoContent();
        }
    }
    catch (PostgresException exception) when (
        exception.SqlState == "23P01" &&
        exception.ConstraintName == "jobs_no_technician_overlap")
    {
        return Results.Conflict(new
        {
            message = "This technician already has a booking during that time."
        });
    }

    if (!await db.Jobs.AnyAsync(job => job.Id == id, cancellationToken))
    {
        return Results.NotFound();
    }

    return Results.Conflict(new { message = "This job is already scheduled." });
});

app.MapPatch("/api/jobs/{id:int}/status", async Task<IResult> (
    int id,
    UpdateJobStatusRequest request,
    DispatchDbContext db,
    CancellationToken cancellationToken) =>
{
    var requiredStatus = request.Status switch
    {
        "In Progress" => "Scheduled",
        "Completed" => "In Progress",
        _ => null
    };

    if (requiredStatus is null)
    {
        return Results.BadRequest(new
        {
            message = "Status must be In Progress or Completed."
        });
    }

    var now = DateTime.UtcNow;

    var updated = await db.Jobs
        .Where(job =>
            job.Id == id &&
            job.TechnicianId != null &&
            job.Status == requiredStatus)
        .ExecuteUpdateAsync(setters => setters
            .SetProperty(job => job.Status, request.Status!)
            .SetProperty(
                job => job.StartedAtUtc,
                job => request.Status == "In Progress" ? now : job.StartedAtUtc)
            .SetProperty(
                job => job.CompletedAtUtc,
                job => request.Status == "Completed" ? now : job.CompletedAtUtc),
            cancellationToken);

    if (updated == 1)
    {
        return Results.NoContent();
    }

    if (!await db.Jobs.AnyAsync(job => job.Id == id, cancellationToken))
    {
        return Results.NotFound();
    }

    return Results.Conflict(new
    {
        message = $"A booked job must be {requiredStatus} before it can move to {request.Status}."
    });
});

app.Run();

public sealed record CreateJobRequest(string? Title, string? Site);

public sealed record ScheduleJobRequest(
    int? TechnicianId,
    DateTime? StartUtc,
    DateTime? EndUtc);

public sealed record UpdateJobStatusRequest(string? Status);