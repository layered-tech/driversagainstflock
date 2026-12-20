<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Prunable;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasRoles, Notifiable, Prunable;

    protected $attributes = ['is_anonymous' => false];

    /** @return Builder<static> */
    public function prunable(): Builder
    {
        $cutoff = now()->subDays(90);

        return static::query()
            ->where('is_anonymous', true)
            ->whereNull('email')
            ->whereNull('osm_uid')
            ->where('created_at', '<', $cutoff)
            ->whereDoesntHave('tokens', fn (Builder $tokens): Builder => $tokens->where('last_used_at', '>=', $cutoff));
    }

    protected function pruning(): void
    {
        $this->tokens()->delete();
    }

    /**
     * The attributes that are mass assignable.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var array<int, string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'is_anonymous' => 'boolean',
            'osm_uid' => 'integer',
            'password' => 'hashed',
        ];
    }
}
