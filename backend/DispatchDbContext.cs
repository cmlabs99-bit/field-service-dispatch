using Microsoft.EntityFrameworkCore;

public sealed class DispatchDbContext(DbContextOptions<DispatchDbContext> options)
    : DbContext(options)
{
    public DbSet<ServiceJob> Jobs => Set<ServiceJob>();
    public DbSet<Technician> Technicians => Set<Technician>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        var jobs = modelBuilder.Entity<ServiceJob>();

        jobs.Property(job => job.Id).HasIdentityOptions(startValue: 3);
        jobs.Property(job => job.Title).HasMaxLength(160);
        jobs.Property(job => job.Site).HasMaxLength(160);
        jobs.Property(job => job.Status).HasMaxLength(32);

        jobs.HasData(
            new ServiceJob
            {
                Id = 1,
                Title = "Replace lobby thermostat",
                Site = "Maple Office Park",
                Status = "Unscheduled"
            },
            new ServiceJob
            {
                Id = 2,
                Title = "Inspect rooftop HVAC unit",
                Site = "Cedar Retail Center",
                Status = "Unscheduled"
            });

        var technicians = modelBuilder.Entity<Technician>();
        technicians.Property(technician => technician.Id).HasIdentityOptions(startValue: 3);
        technicians.Property(technician => technician.Name).HasMaxLength(120);

        technicians.HasData(
            new Technician { Id = 1, Name = "Avery Brooks" },
            new Technician { Id = 2, Name = "Morgan Lee" }
        );

        var scheduledJobs = modelBuilder.Entity<ServiceJob>();

        scheduledJobs.HasOne<Technician>()
            .WithMany()
            .HasForeignKey(job => job.TechnicianId)
            .OnDelete(DeleteBehavior.Restrict);

        scheduledJobs.Property(job => job.ScheduledStartUtc)
            .HasColumnType("timestamp with time zone");

        scheduledJobs.Property(job => job.ScheduledEndUtc)
            .HasColumnType("timestamp with time zone");
    }
}

public sealed class ServiceJob
{
    public int Id { get; set; }
    public required string Title { get; set; }
    public required string Site { get; set; }
    public required string Status { get; set; }
    public int? TechnicianId { get; set; }
    public DateTime? ScheduledStartUtc { get; set; }
    public DateTime? ScheduledEndUtc { get; set; }

    public DateTime? StartedAtUtc { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
}


public sealed class Technician
{
    public int Id { get; set; }
    public required string Name { get; set; }
}