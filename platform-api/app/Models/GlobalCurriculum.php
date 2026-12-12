<?php

namespace App\Models;

use App\Enums\GlobalCurriculumStatus;
use Database\Factories\GlobalCurriculumFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['code', 'title', 'subject', 'language', 'status', 'metadata', 'created_by'])]
class GlobalCurriculum extends Model
{
    /** @use HasFactory<GlobalCurriculumFactory> */
    use HasFactory;

    protected $table = 'global_curricula';

    protected function casts(): array
    {
        return [
            'status' => GlobalCurriculumStatus::class,
            'metadata' => 'array',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function versions(): HasMany
    {
        return $this->hasMany(CurriculumVersion::class);
    }

    public function activities(): HasMany
    {
        return $this->hasMany(CurriculumActivity::class);
    }

    public function adoptions(): HasMany
    {
        return $this->hasMany(CurriculumAdoption::class);
    }
}
