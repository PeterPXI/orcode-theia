<?php

namespace App\Models;

use App\Enums\InstitutionConfigRevisionStatus;
use Database\Factories\InstitutionConfigRevisionFactory;
use DomainException;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['curriculum_adoption_revision_id', 'parent_revision_id', 'revision_number', 'status', 'settings', 'created_by', 'activated_by', 'activated_at'])]
class InstitutionConfigRevision extends Model
{
    /** @use HasFactory<InstitutionConfigRevisionFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::updating(function (InstitutionConfigRevision $revision): void {
            if (in_array($revision->getOriginal('status'), [InstitutionConfigRevisionStatus::Active->value, InstitutionConfigRevisionStatus::Superseded->value], true)) {
                $dirty = array_keys($revision->getDirty());

                if ($revision->getOriginal('status') === InstitutionConfigRevisionStatus::Active->value
                    && $dirty === ['status']
                    && $revision->status === InstitutionConfigRevisionStatus::Superseded) {
                    return;
                }

                throw new DomainException('Activated institution configuration revisions are immutable.');
            }
        });

        static::deleting(function (InstitutionConfigRevision $revision): void {
            if ($revision->status !== InstitutionConfigRevisionStatus::Draft) {
                throw new DomainException('Activated institution configuration revisions cannot be deleted.');
            }
        });
    }

    protected function casts(): array
    {
        return [
            'status' => InstitutionConfigRevisionStatus::class,
            'settings' => 'array',
            'activated_at' => 'datetime',
        ];
    }

    public function adoptionRevision(): BelongsTo
    {
        return $this->belongsTo(CurriculumAdoptionRevision::class, 'curriculum_adoption_revision_id');
    }

    public function parentRevision(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_revision_id');
    }

    public function childRevisions(): HasMany
    {
        return $this->hasMany(self::class, 'parent_revision_id');
    }

    public function overrides(): HasMany
    {
        return $this->hasMany(InstitutionCurriculumOverride::class);
    }

    public function localActivities(): HasMany
    {
        return $this->hasMany(InstitutionActivity::class);
    }
}
